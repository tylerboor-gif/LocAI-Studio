# LocAI v6.7.6 — HUB SPEND / RESILIENCE / EXECUTION TRUTH / UI POLISH / ACCOUNT BALANCE / BEHOLD CLOSURE BUILD PLAN
## Remove the execution-reservation choke point, make provider failover capability-aware, finish the v6.7.5 UI composition, and add honest provider-balance visibility before the Runtime-II Behold rerun

**Date frozen:** 2026-10-03  
**Target release:** `6.7.6`  
**Implementation mode:** isolated Cloud-Sol engineering against the exact owner-supplied v6.7.5 release archive  
**Starting archive:** `LocAI-studio_v6_7_5.zip`  
**Starting archive SHA-256:** `ae9f1cd30362d63cca499bf54de88a7ad71896a6590529fc2925eda9d9c8555c`  
**Starting package version:** `6.7.5`  
**Starting qualified candidate identity:** `1,205` canonical source files · `10ed3bfd6154f37728ccd840393bf64fd9e6eb8a71d3dd1bf5952f2b09fadbb3`  
**Starting qualification run:** `bench_v675_musngklk`  
**Starting v6.7.5 frozen plan SHA-256:** `4a468ebc1112dfbf99a61e7be381454ec4aa3b3bdf4e12f05b0f40af3ef1f5c5`  
**Required delivery:** clean `LocAI-studio_v6_7_6.zip`, inner folder `LocAI-studio_v6.7.6/`

**Primary predecessor build contract:**
- `docs/build-contract/LocAI_v6_7_5_NAVIGATION_HUB_SPEND_AUTHORITY_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-03.md`

**Required UI guidance available in the ChatGPT Project files:**
- `LOCAI_UI_UX_SKILL.md`
- `LOCAI_DESIGN_SYSTEM.md`

These guides are **living design intelligence, not immutable contracts**. Cloud-Sol must read them before meaningful UI work, but use this authority ladder:

1. current v6.7.5 implementation reality;
2. this frozen v6.7.6 build plan and its acceptance claims;
3. current shared LocAI components, tokens, patterns, and owner-accepted v6.7.5 visuals;
4. owner screenshots / live-smoke findings attached to this planning sequence;
5. `LOCAI_UI_UX_SKILL.md`;
6. `LOCAI_DESIGN_SYSTEM.md`;
7. older design docs / historical screenshots.

Do not use the design guides as permission to redesign unrelated surfaces. They exist to help this corrective work land with LocAI's current hierarchy, density, glass treatment, action honesty, responsive behavior, and legibility.

---

# 0. RELEASE INTENT

v6.7.5 is **substantially good**. It must not be rebuilt.

Owner visual smoke reports that roughly 99% of the intended navigation correction landed. More importantly, the first paid execution canary produced useful proof before a remaining spend governor defect stopped the job:

- Claude Sonnet 5.5 successfully planned the job.
- Claude planning spend matched the official Anthropic API console 1:1 in the owner's live comparison.
- Gemini 3.8 Flash was assigned the UI/UX task.
- Gemini entered **Antigravity** successfully.
- Gemini created `workspace/ux-spec.md`.
- LocAI retrieved and pinned the returned execution output into the Hub workspace.
- The next GPT-6.1 Sol implementation task was blocked **before any OpenAI provider request**.
- The block reported approximately `$6.0300` estimated exposure while about `$1.0069` remained under `hub.job`.
- The task inspector showed an approximately `87,703 token` maximum.
- OpenAI Hosted Shell therefore never got a chance to run.

This is not evidence that provider execution is fake. It is evidence that the execution-reservation layer is still applying an over-conservative model subtotal in a way that defeats the explicit owner-authorized Unknown-spend path.

The v6.7.6 release doctrine is:

> **Preserve every proven v6.7.5 path. Fix the exact spend-reservation seam that stopped the paid canary. Make Cost-aware failover capable of moving work between functionally equivalent provider execution environments. Finish the small Projects/Roundtable/Mission Control UI issues found in owner smoke. Add honest live account-balance visibility only where a provider exposes it. Then return the same Three.js canary to the owner as the release gate.**

This is a **corrective + bounded account-finance slice**, not a broad roadmap release.

Do not turn v6.7.6 into:

- TAI / v6.9 work;
- a global composer;
- governor / Luna / Jev / Laya / Verdict integration;
- Seed Lab / Decision Lab implementation;
- slash-routing implementation;
- About Me / About LocAI;
- broad Accounts / Provider Ops redesign;
- Alibaba regional-profile modernization;
- Alibaba billing integration;
- provider model-catalog modernization;
- pricing-table rewrite;
- Artifact Runtime rewrite;
- new Pause/Kill semantics;
- Self-Build itself;
- Forge/unComfy retirement;
- general Mission Control redesign.

---

# 1. CLOUD-SOL EXECUTION DISCIPLINE — READ BEFORE TOUCHING CODE

## 1.1 Work only from the owner-supplied v6.7.5 archive

Create a durable rooted cloud tree such as:

`/workspace/LocAI-studio-v6.7.6`

Do **not** work from:

- `/tmp`;
- disposable overlays;
- transient extraction paths;
- the owner's local Mac;
- browser-local temporary state.

Before edits:

1. verify the supplied ZIP SHA-256 is exactly:
   `ae9f1cd30362d63cca499bf54de88a7ad71896a6590529fc2925eda9d9c8555c`;
2. verify `package.json` reports `6.7.5`;
3. verify the archive contains no `.git`, `node_modules`, or `.locai`;
4. verify the embedded v6.7.5 qualification names candidate fingerprint:
   `10ed3bfd6154f37728ccd840393bf64fd9e6eb8a71d3dd1bf5952f2b09fadbb3`
   with `1,205` canonical source files;
5. initialize/restore git in the rooted working tree;
6. commit the untouched v6.7.5 baseline;
7. copy this build plan byte-exact into `docs/build-contract/`;
8. maintain a durable resume note containing:
   - baseline identity;
   - current checkpoint commit;
   - completed phases;
   - exact blocker, if any;
   - **one explicit NEXT ACTION**.

Checkpoint major phases to git and to the durable Project/Library checkpoint mechanism already used in v6.7.4/v6.7.5.

If a tool ceiling/session limit occurs, resume. Do not redo completed work.

## 1.2 This plan includes the RCA — do not burn the build rediscovering it

The primary source defects have already been located.

Cloud-Sol should confirm the named source locations against the baseline and then implement the scoped correction.

Do not conduct:

- a broad Hub audit;
- a broad provider audit;
- a broad Accounts audit;
- a broad pricing audit;
- a broad design audit;
- a fresh execution-environment research project.

If current source directly contradicts a stated RCA, record the contradiction and adapt narrowly. Do not silently expand scope.

## 1.3 Zero paid/provider/browser validation by builder

Cloud-Sol makes **zero paid provider calls**.

Do not call:

- OpenAI live inference / Hosted Shell;
- Anthropic live inference / Code Execution / Managed Agent;
- Gemini live inference / Antigravity;
- xAI live inference / Code Interpreter;
- DeepSeek live balance;
- Kimi live balance;
- xAI Management API live balance;
- any other provider endpoint.

Do not run:

- browser/computer-use smoke;
- dev-server exploratory clicking;
- owner-local browser automation.

Use:

- mocked provider responses;
- deterministic request-shape tests;
- production-callsite tests;
- mounted UI tests;
- typecheck;
- production build;
- existing Test Bench / Full Release qualification.

The owner performs live canaries after delivery.

## 1.4 Do not mutate predecessor authority

Do not edit the v6.7.5 build plan in place.

This v6.7.6 plan becomes the current build contract.

If the owner sends a clarification after freeze, create an addendum and include it in final qualification authority.

## 1.5 Qualification honesty matters

v6.7.5 correctly stopped pretending that a test-only correction after the full command was the same as an exact-final-tree full-suite pass.

Keep that standard.

If the complete final test command fails:

- distinguish product-source failure from test/fixture expectation failure;
- fix only what is actually wrong;
- rerun the smallest affected packet;
- if production source changed, rerun required final qualification;
- if only a stale test expectation changed, preserve the original successful production build/typecheck receipts and report exact lineage honestly.

Never manufacture a pristine history.

---

# 2. PRESERVE THESE v6.7.5 WINS

Do not reopen these systems unless a required v6.7.6 edit directly touches them:

- LocAI Source production handler;
- LocAI Source source-over-memory precedence;
- cache receipt telemetry/presentation;
- canonical exact-model pricing;
- Global Ledger settlement;
- Claude receipt settlement;
- Gemini 3.8 Interactions transport;
- Gemini Antigravity execution wire;
- execution-output retrieval/import separation;
- execution outputs pinned before task completion;
- duplicate execution revision handling;
- Standalone Hub isolation;
- Build Ledger continuity/fingerprint checks;
- Draft → Plan → Approval lifecycle;
- owner-authorized general Unknown-spend switch;
- separate execution Unknown-cost approval;
- dynamic normal-text Hub max-output allowance from v6.7.5;
- Interact prospective `+ New chat` slideout;
- Projects/Roundtable single-active-parent accordion;
- compact Project/Roundtable creation controls;
- current Roundtable attached-file context policy;
- current Roundtable LocAI Source policy;
- model discovery / qualification lifecycle;
- Sonnet 5.5 exact model contract;
- GPT-6.1 Sol exact model contract;
- package fingerprint gate;
- topbar positions.

The owner has already live-proven:

- v6.7.4 LocAI Source handler;
- v6.7.4 cache receipt UI;
- v6.7.5 Anthropic planning spend reconciliation;
- v6.7.5 Gemini 3.8 Flash → Antigravity;
- v6.7.5 Antigravity output retrieval → pinned Hub workspace artifact.

Do not spend builder time re-proving those with paid calls.

---

# 3. PAID CANARY FAILURE — SOURCE-CONFIRMED RCA

This is the P0 release blocker.

## 3.1 Normal Hub text allowance is no longer the fixed 8,192 bug

v6.7.5 correctly removed the old hardcoded output cap.

Current normal Hub worker request assembly in:

- `src/utils/hub.ts`
- `src/utils/hubModelContract.ts`

does this conceptually:

1. collect applicable budget refs;
2. compute remaining wallet;
3. compute an input upper bound from the assembled request;
4. call `resolveHubRequest(..., { remainingUsd, inputTokenUpperBound })`;
5. derive a max output token allowance from:
   - remaining dollars;
   - exact input rate;
   - exact output rate;
   - input upper bound;
   - model native max.

Keep this.

Do **not** regress to:

- 8,192;
- 16,384;
- 32,768;
- some new fixed "safe coding cap";
- model-native max with no wallet shaping.

The owner canary failed later, at provider execution reservation.

## 3.2 The execution allowance preset is a resource policy, not a wallet

`src/utils/executionAllowance.ts` currently defines:

- Lean: 5 runtime minutes, 3 search rounds, `12,000` max agent tokens;
- Balanced: 20 runtime minutes, 8 search rounds, `50,000` max agent tokens;
- Roomy: 40 runtime minutes, 20 search rounds, `100,000` max agent tokens.

The canary used **Balanced**.

Those values are legitimate *resource policy maxima*. They are not automatically safe dollar reservations.

Do not delete the presets. Do not pretend `50,000 maxAgentTokens` is the same thing as "this task should reserve 50,000 paid output tokens."

## 3.3 `executionReservation()` manufactures a huge known model subtotal

Source:

- `src/utils/executionReservation.ts`

For non-xAI execution environments, current code obtains:

- the model's full `contextWindow`;
- the full configured `maxAgentTokens`;

and computes approximately:

```text
modelUsd =
  full_context_window × worst relevant input/cache-write rate
  +
  min(full_context_window, maxAgentTokens) × output rate
```

Then it adds knowable runtime/tool components.

For GPT Hosted Shell with a large-context model and Balanced `50,000` agent-token policy, this can produce a very large **knownReserveUsd** even when the actual task request is small and the remaining wallet should simply force a smaller bounded model allowance.

This is the primary source of the live `$6.03` block.

## 3.4 `providerExecution.ts` treats that coarse subtotal as a strict known over-budget request

Source:

- `src/utils/providerExecution.ts`

Current logic:

1. computes the remaining wallet;
2. gets `executionReservation(...)`;
3. handles aggregate `reservedUsd == null` / Unknown approval;
4. **unconditionally compares `reservation.knownReserveUsd` against every positive budget ref**;
5. throws `BudgetExceededError` if the coarse known subtotal exceeds remaining.

This means:

> owner authorizes Unknown aggregate spend  
> aggregate remains honestly Unknown  
> but an exaggerated model subtotal built from full context + 50k policy tokens is treated as a real unavoidable known charge  
> task blocks before provider dispatch

The Unknown-spend switch did not technically fail. The "known subtotal" was overestimated and then correctly treated as known.

Fix the subtotal/allowance. Do not weaken the meaning of known over-budget.

## 3.5 Why the v6.7.5 canary produced an ~87k / ~$6 exposure

Do not hard-code this observed value into tests. It is diagnostic evidence.

The task inspector's very large output/token exposure comes from multiple conservative layers being composed:

- model native context/output capability;
- execution allowance policy;
- worst-case reservation math;
- remaining wallet;
- separate normal Hub request allowance.

The exact displayed count is not the acceptance target.

Acceptance is:

> A task with a small real input and approximately $1 of remaining known model budget must not be blocked because an execution preset permits a much larger theoretical envelope. The provider request must be shaped downward to the largest enforceable known model allowance that fits, while unbounded runtime/tool dimensions stay Unknown.

---

# 4. REQUIRED P0 FIX — BUDGET-SHAPED EXECUTION MODEL ALLOWANCE

## 4.1 Keep three financial truths separate

Execution preflight/reservation must represent:

### A. Hard/enforceable aggregate ceiling
A finite total only when LocAI/provider controls can actually bound the full paid exposure.

### B. Known subtotal
The maximum of currently bounded/knowable charged dimensions **for the actual shaped request**.

### C. Unknown exposure
Provider/runtime/tool dimensions whose total cannot be hard-bounded.

Do not collapse these into one number.

Do not label a prediction as a hard ceiling.

Do not label Unknown as `$0`.

## 4.2 Derive execution model tokens from the wallet

Introduce/reuse one production authority that can answer:

> Given this execution candidate, actual task request upper bound, remaining budget, exact text rates, execution preset maximum, and model native maximum, what model-token allowance can LocAI safely place on the wire?

Conceptually:

```text
remaining known wallet
- bounded input reserve for this request
- bounded runtime/service components that truly must be reserved
- bounded paid hosted-tool components that truly must be reserved
= output-dollar headroom

floor(output-dollar headroom / exact output rate)
= budget-derived model output allowance

wire max =
min(
  budget-derived model output allowance,
  execution preset maxAgentTokens,
  provider/model native max
)
```

Use provider-specific wire semantics where necessary.

Do not create a fake universal output parameter where a provider does not expose one.

## 4.3 Use a request-shaped input upper bound

The current non-xAI execution reservation uses the model's **full context window** as input reserve.

That is too coarse for the owner-approved Unknown execution path.

Use an input bound derived from the actual execution request payload / supplied system + prompt + attached text/file metadata that will reach the provider.

It may remain conservative.

It must not assume that every request will fill the entire model context unless the actual wire can autonomously do so and the provider gives LocAI no enforceable way to restrict it. If autonomous retrieval/context growth is itself unbounded, record that dimension as Unknown instead of manufacturing a full-context known charge.

Do **not** casually rewrite the shared UTF-8 worst-case envelope in `billingEnvelope.ts`. Its 4× semantic-character safety factor is intentionally conservative for hard-ceiling work. Reuse its principles where applicable or create a clearly scoped execution-request upper-bound helper.

## 4.4 Keep execution preset semantics

Balanced still means:

- resource policy up to 20 minutes;
- up to 8 search rounds / corresponding tool limits;
- up to 50k agent tokens where financially and provider-contractually allowed.

It does **not** mean:

> reserve/pay for 50k model output tokens no matter what the wallet says.

If only 12k known model output tokens fit the current wallet:

- send/bind 12k;
- retain the other Balanced resource maxima where they remain meaningful;
- report the derived token allowance in diagnostics.

## 4.5 Known over-budget still blocks

If the smallest valid bounded request cannot fit:

- block;
- report the exact reason.

Example:

> input reserve alone + minimum valid output > remaining wallet

That is a real known-over-budget condition.

Owner Unknown-spend approval must **not** bypass it.

## 4.6 Unknown aggregate exposure may proceed only with both relevant approvals

For a Hub execution task with unbounded provider execution dimensions:

- general Hub `allowUnknownSpend` must be on;
- execution `allowUnknownCost` must be on;
- known subtotal must fit the applicable hard wallets;
- unknown dimensions remain explicitly Unknown;
- telemetry remains enabled;
- receipts settle every dimension the provider returns.

This is not "spend safety off."

It is:

> Owner explicitly authorizes the Unknown dimensions while LocAI continues enforcing every dimension it can actually bound.

## 4.7 Add transparent reservation diagnostics

The user should be able to understand why the task was admitted or blocked.

Persist/display enough evidence to reconstruct:

- remaining job wallet;
- remaining role/replacement wallet where applicable;
- provider/model;
- resolved execution environment;
- request/input upper-bound basis;
- exact input rate used;
- exact output rate used;
- execution preset max agent tokens;
- budget-derived max model/agent tokens;
- provider/model native maximum;
- actual sent maximum;
- known model subtotal;
- known runtime subtotal;
- known hosted-tool subtotal;
- aggregate hard reserve if one exists;
- Unknown dimensions/reasons;
- owner Unknown approvals in force.

Do not dump an unreadable JSON wall into the primary UI. Put concise summary in Task/Worker Inspector and preserve detailed evidence in receipts/diagnostics.

---

# 5. COST-AWARE FAILOVER — SOURCE-CONFIRMED SECONDARY BLOCKER

The owner remembered correctly that Hub resilience can transfer interrupted work.

The canary did not transfer because the job was deliberately configured:

- `Ask me`;
- Auto failover OFF.

That is expected.

However, source audit found real limitations that would prevent the desired execution failover even when Cost-aware is enabled.

## 5.1 Current failover cost path rejects most Unknown execution environments

Source:

- `src/utils/failoverCost.ts`

Current execution branch:

```ts
const environment =
  config.environmentId === 'auto'
    ? executionEnvironments(...)[0]?.id
    : config.environmentId;

const reserve = executionReservation(...).reservedUsd;
return reserve == null ? null : 7 * reserve;
```

For OpenAI Hosted Shell, Gemini Antigravity, and Anthropic execution, the aggregate `reservedUsd` is usually `null` because some runtime/tool exposure is correctly Unknown.

Then:

- `failoverReservation()` returns `null`;
- `autoReplacement()` requires `reservationUsd != null`;
- candidate is not eligible for automatic Cost-aware recovery.

So owner-authorized Unknown execution can run normally, but the same Unknown environment may be impossible for Cost-aware automatic failover to select.

That is internally inconsistent.

## 5.2 Current failover checks literal tool IDs instead of functional execution needs

Source:

- `src/utils/buildCrew.ts` → `authorityBlock()`
- `src/utils/hub.ts` → `workerFitness()`

Current checks derive enabled role tools and require candidate model contracts to expose the same tool IDs.

This can reject functionally equivalent execution choices such as:

- GPT Hosted Shell;
- Gemini Antigravity;
- Claude Managed Agent;

even when all can satisfy the task's real need:

- shell;
- filesystem read/write;
- Node;
- package installation;
- artifact export.

Provider tool names are not a portable execution contract.

## 5.3 `auto` environment selection currently uses first eligible

Sources:

- `src/utils/executionBinding.ts`
- `src/utils/failoverCost.ts`

Both use variants of:

```ts
executionEnvironments(provider, model, surface)[0]
```

For Anthropic, eligible environments can include:

1. Code Execution;
2. Managed Agent.

`anthropic-code` lacks:

- Node;
- package install;
- allowlisted network/MCP.

`anthropic-managed` has them.

For a serious coding/Self-Build task, "first eligible" is not enough.

This must be corrected before the Self-Build Behold.

---

# 6. REQUIRED RESILIENCE FIX — FUNCTIONAL EXECUTION REQUIREMENTS

## 6.1 Add an execution requirement vocabulary

Do not overload `SpeakerTools`.

Add/derive a small provider-neutral task execution requirement contract, for example:

```ts
interface TaskExecutionRequirements {
  shell?: boolean;
  python?: boolean;
  node?: boolean;
  filesystemRead?: boolean;
  filesystemWrite?: boolean;
  packageInstall?: boolean;
  persistentWorkspace?: boolean;
  artifactExport?: boolean;
  network?: 'none' | 'allowlist' | 'provider-managed-ok';
  mcp?: boolean;
}
```

Use the existing capability vocabulary in `ExecutionEnvironmentSpec.capabilities` where possible.

Do not invent a second disconnected execution capability registry.

## 6.2 Derive requirements from the task and owner-authorized tools

For an artifact implementation task like the Three.js canary, the required shape is approximately:

- shell;
- filesystem read/write;
- Node;
- package install;
- artifact export;
- potentially network during build/dependency acquisition if the owner-approved environment permits it;
- no runtime network dependency in the finished artifact.

The planner may recommend tools, but deterministic LocAI code must validate the final requirement against the chosen environment.

Do not trust planner prose to grant authority.

## 6.3 Resolve an environment by capabilities, not array position

Create one resolver used by:

- normal Hub execution;
- preflight;
- worker inspector;
- failover candidate scoring;
- resume/failover;
- diagnostics.

Conceptually:

`resolveExecutionEnvironment(provider, model, surface, requirements, explicitOwnerChoice?)`

Rules:

1. explicit owner-selected environment wins if eligible and capable;
2. otherwise filter eligible environments by functional requirements;
3. if exactly one capable environment remains, choose it;
4. if multiple remain, choose the least-powerful sufficient / most appropriate environment using deterministic policy;
5. do not silently upgrade network/tool authority beyond owner permissions;
6. if none satisfy the task, block with exact missing capabilities.

For Claude:

- simple Python-only task may use Code Execution;
- task requiring Node/package install should resolve to Managed Agent.

## 6.4 Cost-aware failover must price each candidate independently

For every replacement candidate:

1. resolve its own environment;
2. compute its own request-shaped input upper bound;
3. derive its own budget-shaped agent/model-token allowance;
4. calculate its own known subtotal;
5. preserve its own Unknown dimensions;
6. compare against the same remaining job/replacement wallet.

Never carry GPT's failed estimate over to Gemini/Claude.

## 6.5 Cost-aware failover with owner-approved Unknown execution

When:

- recovery policy = `cost-aware`;
- durable checkpoint/continuity is valid;
- general Hub Unknown spend is approved;
- execution Unknown cost is approved;
- candidate exact model price is known;
- candidate functional execution requirements are satisfied;
- candidate known subtotal fits the remaining wallet;

then an aggregate-Unknown execution candidate may be eligible for automatic Cost-aware failover.

Required behavior:

- preserve Unknown truth;
- do not fabricate `reservationUsd`;
- record a candidate `knownReserveUsd` / `aggregateBounded:false`;
- preserve unresolved dimensions in failover evidence;
- select only among candidates that meet owner authority and functional requirements.

If automatic selection among multiple Unknown candidates cannot be made honestly from known evidence, pause for owner choice. But **do not reject all owner-authorized Unknown candidates merely because `reservedUsd == null`**.

## 6.6 Preserve workspace/checkpoint continuity

Failover still continues the **same task** and the **same durable workspace**.

Do not:

- create a clean replacement workspace and lose prior edits;
- rerun completed paid work;
- discard returned/pinned artifacts;
- reset task spend to zero;
- erase receipts.

Preserve the existing Build Ledger/fingerprint continuity rules.

## 6.7 Expand failover evidence

Persist enough candidate evidence for later TAI/governor analysis:

- interrupted provider/model/environment;
- candidate provider/model/environment;
- functional requirements;
- missing capabilities for rejected candidates;
- remaining wallet;
- bounded aggregate reservation if present;
- known subtotal if aggregate Unknown;
- unresolved cost dimensions;
- candidate exact cost rates;
- selected candidate and reason;
- owner Unknown approvals;
- prior task spend;
- post-resume settled spend.

This data is future governor training/evaluation material. Keep it structured.

---

# 7. EXECUTION-ENVIRONMENT UI TRUTH

## 7.1 Draft currently reports a singular writing role too early

Source:

- `src/components/ExecutionControl.tsx`
- Hub passes a provider/model from `job.roles.find(r => r.canWrite) ...`

The Draft control currently renders:

> `No eligible execution environment for the selected writing role`

or shows one environment based on one provisional write-capable role.

At Draft, the plan has not assigned actual tasks yet.

Required Draft wording/behavior:

> **Execution environments resolve per eligible assigned worker after planning.**

Optionally show a compact preview list for current write-capable roles:

- GPT-6.1 Sol → Hosted Shell;
- Gemini 3.8 Flash → Antigravity;
- Claude Sonnet 5.5 → Code Execution / Managed Agent.

Do not imply one singular environment governs the entire job.

## 7.2 Worker cards currently expose provider hosted-tool chips, not full execution truth

The owner saw:

- GPT displaying Shell;
- Gemini/Claude not visibly displaying their execution environments.

Source confirms the execution registry separately contains:

### OpenAI `openai-shell`
- shell;
- Python;
- Node;
- filesystem R/W;
- package install;
- persistent workspace;
- artifact export;
- skills;
- allowlisted network.

### Anthropic `anthropic-code`
- shell;
- Python;
- filesystem R/W;
- persistent workspace;
- artifact export;
- no outbound network.

### Anthropic `anthropic-managed`
- shell;
- Python;
- Node;
- filesystem R/W;
- package install;
- persistent workspace;
- artifact export;
- allowlisted network;
- MCP.

### Gemini `gemini-antigravity`
- shell;
- Python;
- Node;
- filesystem R/W;
- package install;
- persistent workspace;
- artifact export;
- provider-managed network;
- MCP.

Worker UI must distinguish:

- model hosted tools;
- provider execution environment(s);
- owner-enabled tools;
- resolved environment for the assigned task.

Do not make Shell's tool chip the only visible clue that execution exists.

## 7.3 Preserve live-proven Gemini path

Do not rewrite Antigravity for UI symmetry.

The owner has already live-proven:

> Gemini 3.8 Flash → Antigravity → `workspace/ux-spec.md` → Hub pinned output.

Use deterministic regression to protect that path.

---

# 8. LEAD TOOL RECOMMENDATIONS + POST-PLAN WORKER EDITING

## 8.1 Lead may recommend, never grant

The Lead planning prompt already supports optional per-task `"tools":[...]`.

Extend planning output / normalization as narrowly as needed so the Lead can additionally make **worker capability recommendations** that are visible to the owner.

Examples:

- "GPT Implementer: Hosted Shell / Node / package install recommended";
- "Gemini UI/UX: Antigravity recommended";
- "Claude Lead: no execution needed for this plan".

Recommendations are advice/evidence.

They do **not**:

- enable tools;
- grant write permission;
- enable network;
- switch execution environment;
- raise spend ceilings;
- authorize Unknown spend.

Owner authority remains explicit.

## 8.2 Edit tools after Plan, before Run

Today role controls live primarily in Draft/Crew setup. The owner should not have to navigate back to Draft and invalidate the planning experience just to enable a missing tool after seeing the DAG.

Required:

- in awaiting-approval Plan state, allow editing the selected worker's:
  - hosted tool toggles;
  - execution environment choice where applicable;
  - write authority only if changing it does not invalidate task/output authority silently;
  - model parameters already supported by `RoleModelControls`;
- revalidate only affected tasks/capabilities/cost projections;
- preserve the generated plan/DAG unless the edit makes the assigned task impossible;
- if the edit invalidates an assigned task, show the exact task and require Revise Plan or a compatible owner correction;
- do not rerun the paid Lead planner automatically.

## 8.3 Preserve planning telemetry

Post-plan edits must not erase:

- planning receipt;
- planning spend;
- plan revisions/history;
- prior evidence.

The owner is editing authority, not pretending the planning call never happened.

---

# 9. NEW LEFT-SIDE WORKER INSPECTOR

## 9.1 Interaction

Clicking a worker/model card in Mission Control opens a **Worker Inspector anchored to the left side** of the board/pane.

The existing Task Inspector remains on the right.

They may coexist.

Rules:

- only one Worker Inspector open at a time;
- clicking another worker replaces the current Worker Inspector;
- clicking the active worker again may collapse it;
- Escape / explicit close closes it;
- opening Worker Inspector must not close an active Task Inspector;
- opening Task Inspector must not close Worker Inspector unless viewport width makes dual inspectors impossible.

On narrow screens, use a safe responsive fallback rather than overlapping content.

## 9.2 Visual direction

Do not clone the current Task Inspector's visual treatment.

The owner explicitly finds the existing inspector visually drab.

Use the Project design guides and current LocAI language to make the Worker Inspector:

- glassy but legible;
- more dimensional than a plain gray square;
- provider-tinted subtly;
- clean information hierarchy;
- compact;
- scroll-safe;
- not a giant card stack;
- not a popover jungle.

Avoid decorative motion that obscures information.

## 9.3 Required information

At minimum:

- worker name / icon / role kind;
- provider + exact model;
- model-selection basis;
- role brief;
- write authority;
- role/job ceiling;
- spent so far;
- exact hosted tools available;
- owner-enabled hosted tools;
- Lead-recommended tools;
- eligible execution environments;
- resolved environment for selected/assigned task;
- environment capabilities relevant to the task;
- model effort/thinking settings;
- estimated/known/Unknown spend state;
- actual runtime/spend after execution;
- receipts/evidence shortcuts where available.

Do not duplicate the full Global Ledger.

---

# 10. MISSION CONTROL COMPOSITION CLEANUP

## 10.1 New Job setup panels → 2×2

Source:

- `src/components/HubWorkspace.tsx`
- `.nj-stack` in `src/styles/30-v6641.css`

Current layout visually reads as:

```text
Sources & context | Run setup
                  | Build From Plan
                  | Resilience / Build Crew
```

Required desktop layout:

```text
Sources & context | Run setup
Build From Plan   | Resilience / Build Crew
```

Use a two-column grid with two logical rows.

Do not force equal card heights when content needs differ.

On narrow screens collapse to one column in a sensible reading order.

## 10.2 Replace `Return to Draft / Return to Plan`

Source:

- `HubWorkspace.tsx` around `.hub-plan-failure-actions`

Current controls are faint, oddly placed, and followed by persistent subtext:

> Clears approval; paid spend and history are retained. Nothing reruns.

Replace owner-facing labels with:

- **Revise setup**
- **Revise plan**

Place them near the approval/lifecycle controls where the user makes the decision.

Semantics:

### Revise setup
Return to crew/source/run configuration while preserving paid planning evidence.

### Revise plan
Reopen plan/DAG revision state while preserving setup and prior planning evidence.

Use tooltip/info microcopy for telemetry preservation instead of a persistent sentence floating in the board.

Do not regress the underlying v6.7.4/v6.7.5 rollback state machine.

---

# 11. PROJECTS POLISH — OWNER SMOKE FINDINGS

These are small, source-confirmed presentation changes.

## 11.1 Parent Rename/Delete pills

Source:

- `src/components/ProjectWorkspace.tsx` → `publishWorkspaceNavigation(...)`

Current:

- Rename/Delete use generic `btn btn-ghost`;
- Home/Overview uses `pw-home-button`.

Required:

- Rename;
- Delete;
- Home/Overview

must share the same compact pill size/shape language.

Add miniature, restrained iconography for Rename/Delete.

Do not turn the header into a toolbar of large buttons.

## 11.2 Child action tooltips

Source around the active chat row:

- Export / Save-to-Gallery controls already carry title/tooltips through `actionsWorkspace`;
- Archive/Rename/Delete rely on `aria-label` only.

`aria-label` is accessibility metadata, not a normal pointer tooltip.

Add consistent hover/focus tooltips/titles for all icon-only actions:

- Save/export as applicable;
- Archive/Restore;
- Rename;
- Delete.

## 11.3 LocAI Source quick mode belongs in the composer

Current advanced source card in Files includes:

- Off / Auto / Armed mode;
- pinned source refs;
- prepared source/digest/Deep Work-style features;
- receipts/evidence.

Required split:

### Composer
Quick `LocAI Source: Off / Auto / Armed` control, consistent with Interact's mental model.

### Files
Keep advanced source management:
- pins;
- prepared maps/digests;
- source evidence;
- advanced source actions.

Do not duplicate state. Both controls must write the same canonical Project `locaiSource.mode`.

## 11.4 Right-align Project model + spend

In the row above the chat pane:

- active chat title/actions remain left;
- model identity + Project spend group move to the right.

Do not change the meaning of the spend chip.

---

# 12. ROUNDTABLE POLISH — OWNER SMOKE FINDINGS

## 12.1 Parent Rename/Delete pills

Same treatment as Projects.

Use current Roundtable header context, not a new toolbar.

## 12.2 Session action tooltips + archive parity

Source:

- `src/components/RoundtableWorkspace.tsx` active session row currently shows:
  - shared export/save actions;
  - Rename;
  - Delete.

Unlike Projects, the Roundtable active-session row does not currently expose Archive/Restore.

Owner expected the relocated session action family to include:

- Save/export;
- Archive/Restore;
- Rename;
- Delete.

Source-audit the existing shared chat/session data model before adding new state. If Roundtable sessions already carry the same archived field/behavior as Project chats, expose the existing behavior here. If no safe canonical archive behavior exists, do **not** invent a second session archive store; record the exact limitation and preserve the current valid actions.

Every icon-only action must have a normal hover/focus tooltip.

## 12.3 LocAI Source quick mode → composer

Current Files pane contains:

- attached-file context mode;
- LocAI Source mode;
- explanation/evidence.

Move only the quick `Off / Auto / Armed` selector to the Roundtable composer.

Keep source evidence/notes in Files.

Use the same canonical `cfg.locaiSource`.

## 12.4 Preserve two distinct context policies

Do not merge these controls.

### Roundtable-attached files
- **Index + read on demand**
- **Full files to every seat**

This governs files explicitly attached to the table.

### LocAI Source
- **Off**
- **Auto**
- **Armed**

This governs the live read-only LocAI repository.

LocAI Source remains index/read-on-demand and must never be distributed wholesale merely because "Full files to every seat" is selected.

The existing Files pane states this explicitly. Preserve that product truth.

## 12.5 Keep session/spend row above Home

Source composition currently renders Roundtable Home content **before** the session/spend row.

That is why Home moves the row to the bottom of the page.

Projects already has the correct composition order.

Move the Roundtable local session/spend row before the conditional Home content so:

- chat view: row sits above chat;
- Home view: same row stays above Home;
- clicking session title still returns to session/chat;
- spend chips remain visible in the expected place.

## 12.6 Improve Roundtable Home family resemblance

Do not clone Project Home field-for-field.

Roundtable Home should clearly look like a sibling surface to Project Home with Roundtable-specific content such as:

- table objective/brief;
- sessions;
- shared sources;
- participants;
- known/Unknown spend;
- artifacts;
- recent activity;
- relevant decisions/results where already present.

Use the same visual grammar, density, card hierarchy, and empty-state quality as Project Home.

No new Roundtable data architecture is required for this polish.

---

# 13. INTERACT — REGRESSION ONLY

Do not redesign Interact.

Preserve and regression-test the v6.7.5 prospective `+ New chat` behavior:

- hidden at rest;
- slideout/reveal on parent hover/focus;
- creates directly;
- created chat becomes permanent sibling.

Do not reintroduce:
- permanent prospective row;
- nested "Start chat";
- new caret behavior.

---

# 14. ARTIFACT OUTPUT — ONE JOB PACKAGE ZIP

## 14.1 Current duplication

`src/components/ArtifactViewer.tsx` exposes `Download package` per artifact, generating an artifact-specific ZIP.

Hub also has job-output/package semantics.

The owner does not want a ZIP button repeated for each artifact in Mission Control.

## 14.2 Required Hub behavior

Within Hub job output:

- individual file/artifact rows may keep:
  - Open/Preview;
  - direct file Download where appropriate;
- do not show a ZIP-package button for every artifact;
- expose **one** job-level package ZIP for all pinned job output.

Do not globally delete generic `ArtifactViewer` package export if Gallery/other surfaces legitimately use it.

Prefer a surface/context prop or Hub-specific presentation rule.

## 14.3 Package contents/evidence

The whole-job package should preserve current output truth:

- pinned artifacts/files;
- relevant artifact lineage;
- current final revisions;
- no duplicate stale revisions unless the existing package contract intentionally includes them.

Do not make the job ZIP replace release-package ZIP semantics for Self-Build jobs. They are related but not identical concepts.

---

# 15. ACCOUNTS MODERNIZATION SLICE 1 — LIVE AVAILABLE BALANCES

This is the only roadmap pull-forward in v6.7.6.

Purpose:

> Give the user a truthful live account-funds signal inside provider Account tabs where the provider exposes it, while keeping it distinct from LocAI's spend ledger and without risking inference credentials/model access.

## 15.1 Financial truths must stay separate

The UI must distinguish:

### Provider available balance
What the provider billing/account API reports as currently available funds/credits.

### Provider usage/cost
Provider-side historical usage/cost reporting where available.

### LocAI Ledger
What LocAI has recorded from its own inference/execution receipts.

### Predicted spend
Future intelligence/forecasting; **not implemented here**.

Never derive "available balance" as:

> starting funds - LocAI Ledger

unless the provider explicitly defines and returns that balance.

## 15.2 v6.7.5 source audit changes the implementation scope

### xAI — already substantially implemented
Current code already has:

- saved Management API key;
- saved team ID;
- Management API validation;
- prepaid balance fetch;
- transactions;
- postpaid spending-limit display;
- Account UI.

Do not rebuild this.

**But correct one parsing issue:** current `getCreditBalance()` reconstructs the balance by summing `changes`, even though xAI's official response includes authoritative `total.val`.

Required:
- prefer official `total.val` as the prepaid balance;
- normalize it to the existing cents/USD UI model;
- use transaction reconstruction only as a diagnostic fallback if `total` is absent;
- never show `$0` because parsing failed;
- add explicit error/stale state.

### Kimi — already implemented
Current code already has:

- `GET /v1/users/me/balance`;
- existing Kimi inference credential;
- Platform balance UI;
- manual refresh.

Do not rewrite it.

Bring it into the consistent Account-balance presentation:
- source = Kimi Platform;
- currency = USD for the international `api.moonshot.ai` endpoint currently used by LocAI;
- available balance;
- optional voucher/cash detail if easy and source-supported;
- last refreshed;
- stale/error state.

Preserve Kimi's important platform fact:
- `platform.kimi.ai` keys and `platform.kimi.com` keys are separate;
- current LocAI proxy targets `https://api.moonshot.ai`.

### DeepSeek — missing and should be added
The generic `ProviderAccountPage` currently explicitly says no billing endpoint is wired.

Official API supports:

`GET https://api.deepseek.com/user/balance`

with the existing normal Bearer inference API key.

Implement a small DeepSeek balance helper through the existing `/deepseek` same-origin proxy.

Return/display:
- `is_available`;
- each provider-returned `currency` (`USD` or `CNY`);
- `total_balance`;
- `granted_balance`;
- `topped_up_balance`;
- fetched timestamp;
- error/stale state.

Use the **existing DeepSeek inference credential** already stored by LocAI. Do not create an admin credential.

### OpenAI — no live remaining-balance integration in this slice
OpenAI exposes organization Usage/Costs to admin credentials, but that is not the same as a supported remaining prepaid-credit balance endpoint.

Show an honest state such as:

> Balance: not exposed by the supported API · use provider console

Do not add/store a new OpenAI admin key for v6.7.6.

### Anthropic — no live remaining-balance integration in this slice
Do not derive remaining credits from LocAI spend.

Show honest console/not-exposed state.

Do not add/store a new Anthropic admin key for this slice.

### Gemini — no API balance integration in this slice
Google AI Studio now exposes Prepay balance in its Billing UI, but current official guidance says balance management/history is in AI Studio Billing. Do not bolt Cloud Billing OAuth into this corrective release.

Show honest console-only/not-exposed state.

### Z.ai — no trusted balance endpoint in this slice
Keep honest unavailable state.

### Alibaba — EXPLICITLY DEFERRED
Do not add Alibaba balance/billing credentials in v6.7.6.

Alibaba regional workspace/profile modernization is a separate post-v6.7.6 item.

## 15.3 xAI credential safety — hard invariant

The user already has an xAI Management key saved in LocAI.

Use it.

Do not ask for a replacement unless the stored management credential is absent/invalid.

The xAI Management key is **additive** to the inference key.

Cloud-Sol must **not**:

- replace the inference key with the Management key;
- rotate the inference key;
- update the inference key;
- edit inference ACLs;
- create a new inference key;
- change model ACLs;
- change endpoint ACLs;
- change rate limits;
- change model availability.

The current xAI Account page already contains broader Management API functionality, including ACL/key controls from older work. **Do not touch that authority for this release except where necessary to read/display balance safely.**

Balance work is read-only.

## 15.4 Shared presentation contract

Use a compact shared presentation pattern where practical, not a forced shared transport abstraction.

Each provider Account tab should make these states legible:

- `Available balance`;
- currency;
- provider/source;
- `Last refreshed`;
- Refresh action where supported;
- stale state;
- fetch error;
- credential missing / additional management credential required;
- provider does not expose balance.

Never display `$0.00` for:

- no credential;
- failed fetch;
- parse failure;
- unsupported provider.

`$0.00` is valid only when the provider explicitly reports zero.

## 15.5 Balance fetch must never block product use

A failed balance request must not:

- mark the inference connection disconnected;
- disable a model;
- clear/rotate a key;
- block Interact;
- block Projects;
- block Roundtable;
- block Hub;
- mutate model discovery state.

Balance is an informational Account feature.

Inference readiness remains owned by the existing connection/model authority.

## 15.6 Frozen first-party balance facts

Use these facts; do not browse again unless source implementation directly contradicts them.

### xAI
Management API:
- separate Management key from inference API key;
- base: `https://management-api.x.ai`;
- prepaid endpoint:
  `GET /v1/billing/teams/{team_id}/prepaid/balance`;
- response includes authoritative `total.val` in USD cents and balance changes.

Official sources:
- `https://docs.x.ai/developers/management-api-guide`
- `https://docs.x.ai/developers/rest-api-reference/management/billing`
- `https://docs.x.ai/developers/rest-api-reference/inference`

### DeepSeek
- `GET https://api.deepseek.com/user/balance`;
- auth: normal Bearer API key;
- returns `is_available` and `balance_infos[]`;
- each entry returns currency, total, granted, topped-up.

Official source:
- `https://api-docs.deepseek.com/api/get-user-balance/`

### Kimi international
- `GET https://api.moonshot.ai/v1/users/me/balance`;
- auth: normal Moonshot inference key;
- returns available/voucher/cash balance;
- international endpoint balance unit is USD;
- `.ai` and `.com` keys are independent.

Official source:
- `https://platform.kimi.ai/docs/api/balance`

### Gemini
- Prepay balance is managed/viewed in AI Studio Billing;
- do not infer it from Cloud Billing cost data;
- no balance API integration in this release.

Official source:
- `https://ai.google.dev/gemini-api/docs/billing`

---

# 16. SOURCE MAP — START HERE, DO NOT WANDER

## P0 execution/spend

- `src/utils/executionAllowance.ts`
- `src/utils/executionReservation.ts`
- `src/utils/providerExecution.ts`
- `src/utils/executionEnvironment.ts`
- `src/utils/executionBinding.ts`
- `src/utils/hubModelContract.ts`
- `src/utils/hub.ts`
- `src/utils/inferenceBroker.ts`
- `src/utils/billingEnvelope.ts` — inspect/preserve; do not rewrite casually
- `src/utils/servicePricing.ts`

## Resilience/failover

- `src/utils/failoverCost.ts`
- `src/utils/buildCrew.ts`
- `src/utils/hub.ts`
- `src/utils/hubPreflight.ts`
- `src/utils/buildLedger.ts`
- `tests/recovery-review/cost-aware-failover.ts`
- `tests/provider-wire/execution-environments.ts`
- `tests/provider-wire/hub-spend-authority.tsx`

## Mission Control / worker UI

- `src/components/HubWorkspace.tsx`
- `src/components/ExecutionControl.tsx`
- `src/components/HubRoleControls.tsx`
- `src/styles/16-hub.css`
- `src/styles/30-v6641.css`
- newer Hub style layers that already override these selectors

## Projects/Roundtable

- `src/components/ProjectWorkspace.tsx`
- `src/components/RoundtableWorkspace.tsx`
- `src/components/LocaiSourceControl.tsx`
- shared workspace navigation/action helpers
- current Project Home / Roundtable Home styles

## Artifacts

- `src/components/ArtifactViewer.tsx`
- Hub job-files/output package helpers
- `src/utils/artifactPackage.ts`
- pinned output/job package code

## Accounts/balance

- `src/pages/Account.tsx` — xAI
- `src/utils/management.ts` — xAI
- `src/pages/KimiAccount.tsx`
- `src/utils/kimi.ts`
- `src/pages/ProviderAccount.tsx` — DeepSeek/Z.ai/Alibaba generic page
- `src/App.tsx` — pass DeepSeek credential where required
- `src/utils/providerConnections.ts`
- `src/utils/deepseek.ts` or a small new balance helper adjacent to it
- `vite.config.ts` — existing `/deepseek`, `/kimi`, `/mgmt` proxies; do not add an unnecessary new proxy

---

# 17. DETERMINISTIC TEST STRATEGY — TARGETED DURING DEVELOPMENT

Add/extend permanent suites by mechanism. Do not create a pile of one-off version-named tests if an existing permanent suite owns the behavior.

## 17.1 Execution reservation canary reproduction — REQUIRED

Add a deterministic production-path fixture matching the failed live canary shape:

- job ceiling: `$2.00`;
- prior planning/UI/UX spend leaves approximately `$1.00` remaining;
- GPT-6.1 Sol writer;
- Hosted Shell eligible;
- Balanced execution allowance;
- general Unknown spend ON;
- execution Unknown cost ON;
- actual task input is small;
- exact model pricing known.

Assert:

1. aggregate exposure remains Unknown if runtime/tool total is unbounded;
2. known model subtotal is derived from the shaped request, not full context + 50k blindly;
3. known subtotal fits remaining wallet when a valid smaller model allowance exists;
4. wire receives a budget-derived max output/agent-token value;
5. value is >0 and <=:
   - remaining-budget-derived allowance;
   - Balanced maxAgentTokens;
   - model native max;
6. provider dispatch occurs in the fake transport;
7. known over-budget still blocks if even minimum valid request cannot fit;
8. telemetry/receipts remain enabled.

Do not assert the exact live `87,703` or `$6.0300` values.

## 17.2 Unknown execution approvals stay separate

Prove all combinations:

### General Unknown OFF / execution Unknown ON
Hub execution remains blocked where aggregate pricing is Unknown.

### General Unknown ON / execution Unknown OFF
Execution remains blocked.

### Both ON
May proceed if known subtotal fits.

### Both ON + known subtotal genuinely exceeds wallet
Still blocks.

## 17.3 Functional environment resolution

Create deterministic cases:

### GPT
Task requires Node + package install + filesystem write + artifact export:
- resolves Hosted Shell.

### Gemini 3.8 Flash
Same requirements:
- resolves Antigravity.

### Claude Sonnet 5.5
Task requires only Python/fs:
- Code Execution may be eligible.

Task requires Node/package install:
- Code Execution is insufficient;
- Managed Agent resolves.

### Unsupported candidate
Exact missing capability is reported.

## 17.4 Cost-aware failover with Unknown aggregate execution

Extend `tests/recovery-review/cost-aware-failover.ts`.

Fixture:

- interrupted GPT Hosted Shell task;
- durable checkpoint exists;
- Cost-aware recovery enabled;
- both Unknown approvals are on;
- remaining job wallet is positive;
- Gemini/Claude replacement candidates available;
- replacement environment satisfies functional task needs;
- aggregate execution reserve is Unknown;
- known subtotal fits.

Assert:

- candidate is not rejected solely because `reservedUsd == null`;
- each candidate is recalculated independently;
- selected candidate carries its own environment;
- failover evidence records known subtotal + Unknown reasons;
- same task/workspace/checkpoint continues;
- prior spend remains;
- no completed work reruns.

Also test candidate known subtotal > remaining:
- candidate is rejected.

## 17.5 Worker inspector / post-plan edits

Mounted UI test should prove:

- click worker A → left inspector opens;
- click worker B → same inspector region switches to B;
- Task Inspector can remain open on right;
- no overlapping multiple worker inspectors;
- recommended tools are visibly recommendations, not enabled authority;
- owner can enable a recommended tool pre-run;
- affected task revalidates;
- planning spend/history remains;
- no paid planner rerun is triggered.

## 17.6 Draft execution truth

Mounted UI:

- multiple write-capable roles with different providers;
- execution ON;
- Draft no longer claims one singular selected writing role;
- eligible execution environments are represented honestly;
- Gemini/Claude environment capability is visible, not just GPT Shell.

## 17.7 Mission Control layout/actions

Mounted/style contract:

- setup is two columns/two logical rows at desktop width;
- responsive fallback exists;
- lifecycle area renders `Revise setup` / `Revise plan`;
- underlying rollback behavior preserves receipts/spend/history.

## 17.8 Projects/Roundtable polish

Mounted tests:

### Projects
- Rename/Delete/Home share pill treatment class/geometry contract;
- icon actions have tooltips;
- composer LocAI Source updates canonical mode;
- Files advanced source card remains;
- model/spend group is right-aligned;
- Home/chat roundtrip still works.

### Roundtable
- same parent pill/tooltips;
- composer LocAI Source updates `cfg.locaiSource`;
- attached-file mode remains separate;
- Full files never changes LocAI Source to wholesale injection;
- session/spend row renders before Home content;
- Home has Project-family structure;
- spend chips remain right-justified / Total last;
- archive action only if backed by canonical existing state.

## 17.9 Artifact ZIP

Mounted/output test:

- Hub artifact rows do not each show `Download package`;
- normal artifact Open/Download remains where relevant;
- one job-level package ZIP is available;
- generic ArtifactViewer package export outside Hub is preserved if currently required.

## 17.10 Account balances

All network tests use mocks.

### xAI
Mock official payload with:
- `total.val`;
- balance changes whose arithmetic intentionally differs from a truncated subset.

Assert UI uses `total.val`, not reconstructed transactions.

Test:
- existing saved Management key/team ID reused;
- no inference credential writes;
- no ACL mutation calls.

### DeepSeek
Mock:
- USD balance;
- CNY balance;
- `is_available:false`;
- 401;
- malformed payload.

Assert:
- provider-reported zero shows zero;
- failed/malformed fetch shows error/Unknown, never `$0`;
- inference connection remains intact.

### Kimi
Protect existing fetch path and add consistent timestamp/source/currency behavior.

### Unsupported providers
OpenAI / Anthropic / Gemini / Z.ai render honest unavailable/console-only state, not zero.

---

# 18. IMPLEMENTATION PHASES — CHECKPOINT EACH MAJOR PHASE

## Phase A — freeze baseline + confirm targeted RCA

- verify ZIP/package/fingerprint identities;
- copy frozen plan;
- read UI design guides;
- confirm named source locations;
- create baseline commit;
- write resume note.

**Checkpoint A.**

Do not edit product before baseline is recoverable.

## Phase B — execution reservation P0

Implement:
- request-shaped execution input bound;
- budget-shaped execution model token allowance;
- known subtotal vs Unknown aggregate separation;
- production wire integration;
- diagnostics/evidence.

Targeted tests only.

**Checkpoint B.**

Do not proceed while the live-canary reproduction fixture still produces the artificial ~$6-style block.

## Phase C — capability-aware environment resolver

Implement one execution environment resolver used by:
- normal binding;
- preflight;
- diagnostics;
- failover.

Fix Claude multi-environment selection.

Protect Gemini Antigravity.

**Checkpoint C.**

## Phase D — Cost-aware failover composition

Implement:
- functional requirement matching;
- per-candidate environment resolution;
- per-candidate reservation/known subtotal;
- approved-Unknown candidate handling;
- richer failover evidence;
- same-workspace continuity.

Targeted recovery tests.

**Checkpoint D.**

## Phase E — Mission Control worker authority UX

Implement:
- Lead recommendations;
- post-plan/pre-run tool/environment editing;
- left Worker Inspector;
- coexistence with right Task Inspector;
- Draft execution truth.

Use design guides.

**Checkpoint E.**

## Phase F — Mission Control composition polish

Implement:
- 2×2 setup layout;
- Revise setup / Revise plan;
- compact explanatory tooltips;
- one job-level package ZIP / suppress redundant Hub per-artifact ZIP.

**Checkpoint F.**

## Phase G — Projects / Roundtable polish

Implement all owner smoke items:
- parent pills;
- tooltips;
- composer Source controls;
- right alignment;
- Roundtable row order;
- Roundtable Home parity;
- archive parity only if canonical.

Do not redesign Interact.

**Checkpoint G.**

## Phase H — Account balance Slice 1

Order:

1. correct xAI authoritative total parsing / stale state;
2. preserve and normalize Kimi display;
3. implement DeepSeek balance;
4. add honest unsupported states;
5. prove credential non-mutation.

Do not touch Alibaba billing/profile work.

**Checkpoint H.**

## Phase I — docs / release identity / owner smoke handoff

Update current docs in place, including:

- `BUILD_STATE.md`;
- current start/handoff doc used by this repo;
- current history/changelog;
- code map if affected;
- v6.7.6 release notes;
- in-app Releases;
- owner smoke checklist;
- capability/account-finance docs only where current project convention requires.

Document:

- why v6.7.5 canary failed;
- why general Unknown approval was not itself broken;
- execution reservation correction;
- functional failover;
- balance-source authority;
- Alibaba deferred;
- live canary still owner-pending.

**Checkpoint I.**

## Phase J — one final qualification sequence

After final production-source edit:

1. version consistency;
2. `npm run typecheck`;
3. `npm test`;
4. production build;
5. Full Release Bench with promotion against this frozen v6.7.6 plan.

Do not repeat successful final checks without cause.

If Bench fails:
- fix exact unproven/contradicted claims;
- rerun smallest affected checks;
- rerun qualification as required.

Once promoted:
- no source edits.

## Phase K — package exact promoted tree

Use the existing gated release packager.

Required:
- archive `LocAI-studio_v6_7_6.zip`;
- inner root `LocAI-studio_v6.7.6/`;
- exclude `.git`, `node_modules`, `.locai`, temp/cache;
- include fresh `dist/`;
- packaged normalized candidate fingerprint == promoted candidate fingerprint;
- explicit MATCH.

---

# 19. OWNER LIVE SMOKE HANDOFF — CLOUD-SOL MUST NOT RUN THESE

## Smoke A — free visual/UI lap

Owner checks:

### Projects
- header action pills;
- icon tooltips;
- Source mode in composer;
- advanced Source still in Files;
- model/spend right alignment.

### Roundtable
- parent pills;
- session action tooltips;
- Source mode in composer;
- attached-file context control remains separate;
- session/spend row stays above Home;
- Home parity.

### Mission Control
- 2×2 setup;
- Revise setup/plan;
- Worker Inspector on left;
- Task Inspector on right;
- worker environment truth;
- post-plan tool edits;
- single job-package ZIP.

## Smoke B — account balances

Owner may check:

### xAI
- existing Management key is picked up automatically;
- balance refresh works;
- inference model availability unchanged;
- no key re-entry required.

### DeepSeek
- normal inference key retrieves provider balance;
- currency/details display truthfully.

### Kimi
- existing live balance still works.

No Alibaba balance test.

## Smoke C — v6.7.6 Behold gate: same Three.js canary

Use the same essential canary to avoid moving the goalposts.

### Goal

> Build a self-contained interactive Three.js visualization as a finished web artifact. Use an execution environment to implement it. It must run entirely inside LocAI's Artifact Runtime with no CDN/network dependencies at runtime. Include persistent interactive state and at least one meaningful control. Verify it, return the finished artifact, and preserve all execution/cost/tool receipts. Use the Three.js library in the implementation; bundle/vendor everything required into the returned artifact.

### Suggested crew

- **Lead:** Claude Sonnet 5.5
- **Implementer:** GPT-6.1 Sol
- **UI/UX:** Gemini 3.8 Flash

### Suggested run settings

- Standalone;
- Final artifact review;
- parallel workers: `2`;
- job ceiling: approximately `$2`;
- general `Allow Hub run with Unknown spend`: ON;
- Execution: ON;
- allowance: Balanced;
- execution `Approve execution with unknown total cost`: ON;
- durable checkpoints: ON;
- resume same workspace: ON;
- **Cost-aware failover: ON**;
- Build From Plan: empty.

### Owner observes

- Claude planning receipt;
- Lead tool/environment recommendations;
- Gemini Antigravity path remains healthy if assigned;
- GPT reaches Hosted Shell unless a legitimate failover occurs;
- no artificial full-context/50k reservation block;
- if failover occurs, replacement is recalculated and functionally eligible;
- artifact is returned/pinned;
- artifact runs in Runtime II;
- no runtime CDN/network dependency;
- persistent state works;
- receipts/ledger remain visible;
- one job package download exists.

## Smoke D — Self-Build Behold only after Smoke C passes

Do **not** call v6.7.6 Self-Build-proven merely because deterministic tests pass.

After Three.js passes, owner may run the serious benchmark:

> current LocAI baseline + frozen real build plan → Hub → contained implementation → deterministic qualification → final LocAI ZIP.

Benchmark target remains approximately:

- single cloud engineer today: `$~20`, `2–3 hours`;
- Hub target: `$5–10`, `<1 hour`;
- accepted quality equal/better;
- no major owner rescue.

---

# 20. STOP CONDITIONS

Stop and report rather than fake completion if:

1. supplied ZIP SHA does not match;
2. package version is not 6.7.5;
3. embedded candidate identity materially differs from the baseline stated here;
4. fixing execution reservation would require disabling/lying about spend telemetry;
5. provider wire lacks any enforceable model-token control needed for a claimed hard model subtotal;
6. Cost-aware failover cannot safely preserve workspace continuity;
7. a proposed post-plan edit would silently rerun the paid planner;
8. balance implementation requires replacing or mutating an inference credential;
9. xAI balance requires ACL/key mutation rather than read-only retrieval;
10. DeepSeek balance requires a credential other than the existing API key contrary to the frozen contract;
11. Kimi balance implementation would require switching `.ai`/`.com` platform without owner intent;
12. Alibaba work becomes necessary — it is out of scope;
13. production-source changes after promotion would invalidate the exact candidate.

Do not solve a stop condition with a hidden workaround.

---

# 21. DEFINITION OF DONE

v6.7.6 is complete only when all of these are true:

> Exact v6.7.5 owner baseline is preserved and versioned to 6.7.6.

> The execution reservation path no longer treats full model context + preset max agent tokens as an unavoidable known charge for every task.

> Execution model allowance is budget-shaped from the actual request upper bound and remaining wallet.

> Known over-budget still blocks.

> Aggregate Unknown stays Unknown and requires both relevant owner approvals.

> Telemetry/receipts/Global Ledger remain enabled.

> Cost-aware failover can evaluate owner-approved Unknown execution candidates using known subtotal + functional capability truth.

> Failover recomputes each candidate independently.

> Functional execution capability matching works across OpenAI Hosted Shell, Gemini Antigravity, and Anthropic environments.

> Claude Node/package-install work resolves to an environment that actually supports those capabilities.

> Draft no longer lies about one singular "selected writing role" environment before planning.

> Worker cards/inspector expose execution-environment truth consistently across providers.

> Lead may recommend tools without granting them.

> Owner may edit worker tools/execution post-plan/pre-run without automatically repurchasing the plan.

> Left Worker Inspector coexists with right Task Inspector and replaces itself on worker selection.

> Mission Control setup is 2×2 on desktop and responsive.

> Revise setup / Revise plan replace the unclear rollback strip without losing paid history.

> Hub no longer shows a redundant ZIP package button on every individual artifact.

> Projects/Roundtable parent controls and tooltips meet owner smoke requirements.

> Project model/spend is right-aligned.

> Project/Roundtable quick LocAI Source mode lives in composer while advanced source management remains in Files.

> Roundtable attached-file context mode remains separate from LocAI Source.

> Roundtable session/spend row stays above Home.

> Roundtable Home visually belongs to the Project Home family.

> xAI Account uses the existing Management key and authoritative provider `total` balance field without changing inference ACL/model access.

> Kimi live balance remains working and honest.

> DeepSeek live balance is added using the existing inference key.

> Unsupported providers show honest unavailable/console-only balance state, never fake zero.

> Alibaba is untouched.

> Interact prospective New Chat remains working.

> Gemini Antigravity regression stays green.

> LocAI Source/cache receipt regressions stay green.

> Typecheck passes.

> Permanent deterministic suites pass with honest evidence lineage.

> Production build passes.

> Full Release Bench promotes the exact candidate.

> Packaged fingerprint exactly matches the promoted tree.

> The owner receives the Three.js canary instructions; Cloud-Sol does not run the paid canary.

---

# 22. MACHINE-READABLE v6.7.6 ACCEPTANCE APPENDIX

Store this plan as the release build contract. Grade these claims from real production callsites/mounts/wire fixtures, not helper-only stand-ins.

```yaml
release: "6.7.6"
schema: "locai-build-claims-v1"

claims:
  - id: execution.reservation.request_shaped_input
    required: true
    evidence: [production-callsite, production-behavior]

  - id: execution.reservation.budget_shaped_agent_tokens
    required: true
    evidence: [production-callsite, production-behavior, wire-request]

  - id: execution.reservation.no_full_context_preset_false_block
    required: true
    evidence: [production-callsite, production-behavior, wire-request]

  - id: execution.reservation.known_over_budget_still_blocks
    required: true
    evidence: [production-behavior, wire-request]

  - id: execution.reservation.unknown_dimensions_preserved
    required: true
    evidence: [production-behavior, wire-request]

  - id: execution.reservation.dual_unknown_approval
    required: true
    evidence: [production-mount, production-callsite, production-behavior]

  - id: execution.reservation.telemetry_preserved
    required: true
    evidence: [production-callsite, production-behavior]

  - id: execution.environment.functional_requirement_contract
    required: true
    evidence: [production-callsite, production-behavior]

  - id: execution.environment.claude_capability_aware_resolution
    required: true
    evidence: [production-behavior, wire-request]

  - id: execution.environment.gemini_antigravity_preserved
    required: true
    evidence: [production-callsite, production-behavior, wire-request]

  - id: execution.ui.per_worker_environment_truth
    required: true
    evidence: [production-mount, production-behavior]

  - id: recovery.cost_aware_unknown_execution_candidate
    required: true
    evidence: [production-callsite, production-behavior]

  - id: recovery.cost_aware_per_candidate_recalculation
    required: true
    evidence: [production-callsite, production-behavior]

  - id: recovery.functional_environment_equivalence
    required: true
    evidence: [production-callsite, production-behavior]

  - id: recovery.same_workspace_checkpoint_continuity
    required: true
    evidence: [production-behavior]

  - id: recovery.failover_evidence_known_vs_unknown
    required: true
    evidence: [production-behavior]

  - id: hub.plan.lead_tool_recommendations_non_authoritative
    required: true
    evidence: [production-callsite, production-mount, production-behavior]

  - id: hub.plan.postplan_worker_tool_edit
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.plan.postplan_edit_preserves_paid_history
    required: true
    evidence: [production-behavior]

  - id: hub.ui.worker_inspector_left_singleton
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.ui.worker_and_task_inspectors_coexist
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.ui.setup_grid_2x2
    required: true
    evidence: [production-mount]

  - id: hub.ui.revise_setup_revise_plan
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.artifacts.single_job_package_zip
    required: true
    evidence: [production-mount, production-behavior, artifact]

  - id: projects.ui.parent_action_pills
    required: true
    evidence: [production-mount]

  - id: projects.ui.child_action_tooltips
    required: true
    evidence: [production-mount]

  - id: projects.locai_source.composer_quick_mode
    required: true
    evidence: [production-mount, production-behavior]

  - id: projects.ui.model_spend_right_align
    required: true
    evidence: [production-mount]

  - id: roundtable.ui.parent_action_pills
    required: true
    evidence: [production-mount]

  - id: roundtable.ui.session_action_tooltips
    required: true
    evidence: [production-mount]

  - id: roundtable.locai_source.composer_quick_mode
    required: true
    evidence: [production-mount, production-behavior]

  - id: roundtable.context.attached_files_source_separate
    required: true
    evidence: [production-mount, production-behavior]

  - id: roundtable.ui.local_row_before_home
    required: true
    evidence: [production-mount, production-behavior]

  - id: roundtable.ui.home_project_family_parity
    required: true
    evidence: [production-mount]

  - id: accounts.balance.xai_existing_management_key
    required: true
    evidence: [production-callsite, production-behavior]

  - id: accounts.balance.xai_authoritative_total
    required: true
    evidence: [production-callsite, production-behavior, wire-request]

  - id: accounts.balance.xai_does_not_mutate_inference_acl
    required: true
    evidence: [production-callsite, production-behavior]

  - id: accounts.balance.kimi_preserved
    required: true
    evidence: [production-callsite, production-behavior, wire-request]

  - id: accounts.balance.deepseek_live
    required: true
    evidence: [production-callsite, production-mount, production-behavior, wire-request]

  - id: accounts.balance.unsupported_never_fake_zero
    required: true
    evidence: [production-mount, production-behavior]

  - id: accounts.balance_failure_never_blocks_inference
    required: true
    evidence: [production-behavior]

  - id: release.interact_prospective_new_chat_preserved
    required: true
    evidence: [production-mount, production-behavior]

  - id: release.locai_source_regression_preserved
    required: true
    evidence: [production-callsite, production-behavior]

  - id: release.cache_receipt_regression_preserved
    required: true
    evidence: [production-mount, production-behavior]

  - id: release.package_hygiene
    required: true
    evidence: [production-behavior, artifact]

  - id: release.shipped_fingerprint_match
    required: true
    evidence: [production-behavior, artifact]
```

---

# 23. FINAL REMINDERS TO CLOUD-SOL

1. **v6.7.5 is the baseline. Do not reconstruct v6.7.4.**
2. **Use the owner-supplied ZIP SHA in this plan.**
3. **Root the cloud worktree and checkpoint it.**
4. **Do not rerun completed phases after a session/tool ceiling. Resume from the durable note.**
5. **The P0 RCA is already known: executionReservation uses full context + preset max agent tokens, then providerExecution treats that inflated known subtotal as unavoidable. Fix that seam.**
6. **Do not weaken real known-over-budget protection.**
7. **Owner-authorized Unknown does not mean `$0`, unlimited, or telemetry-off.**
8. **Do not bring back any magic output cap.**
9. **Do not conflate execution resource presets with guaranteed spend.**
10. **Cost-aware failover must understand functional execution equivalence, not identical provider tool names.**
11. **Do not use `[0]`/first eligible environment when task capabilities require a stronger environment.**
12. **Claude must be able to use Managed Agent when Node/package-install work requires it.**
13. **Protect the already-live Gemini Antigravity path.**
14. **Lead recommendations are non-authoritative. The owner grants tools.**
15. **Post-plan worker edits must not silently buy another Lead plan.**
16. **Worker Inspector goes LEFT. Task Inspector stays RIGHT. One worker inspector at a time. Make the new inspector look intentional.**
17. **The New Job setup region becomes 2×2; do not make four equal-height tombstones.**
18. **Revise setup / Revise plan replaces the weird rollback strip without erasing spend/history.**
19. **One Hub job package ZIP. Do not globally delete useful ArtifactViewer behavior on other surfaces.**
20. **Move only the quick LocAI Source mode to Projects/Roundtable composers. Advanced source management stays in Files.**
21. **Roundtable attached-file context and LocAI Source are separate authorities. Preserve both.**
22. **Do not invent a new Roundtable archive store just to satisfy an icon request. Reuse canonical state or document the limitation.**
23. **xAI Management key is additive. NEVER replace or mutate the inference key/ACLs for balance display.**
24. **Use xAI `total.val`, not transaction arithmetic, as the authoritative prepaid balance when present.**
25. **DeepSeek balance uses the existing DeepSeek inference key.**
26. **Kimi balance already exists. Preserve it; do not rebuild it.**
27. **Unsupported provider balance is Unknown/console-only, not `$0`.**
28. **Do not touch Alibaba billing or regional-profile architecture in this release.**
29. **No paid/provider/browser/dev-server smoke by builder. Ty owns the live canary.**
30. **Use production-path evidence. Helper-only green tests are not sufficient.**
31. **If a current test protects the wrong behavior, fix the test. Do not preserve a green lie.**
32. **When the release gate passes, stop touching the source tree. Package the exact promoted candidate.**
