# LocAI v6.7.9 — HUB PRODUCT TRUTH / STERLING CLOSURE BUILD PLAN
## Make Hub trustworthy enough to earn the Three.js closure smoke, repair false-positive qualification, finish Accounts/Alibaba truth, and ship one polished release rather than another “almost” corrective

**Date frozen:** 2026-10-05  
**Target release:** `6.7.9`  
**This is a real version bump. Do not reissue `6.7.8`.**  
**Starting archive:** `LocAI-studio_v6_7_8.zip`  
**Starting archive SHA-256:** `4df33b171facc286c0eb64d0b0025c7dca73cfdecb9c7b947a9f1eaacc8e1f44`  
**Starting package version:** `6.7.8`  
**Implementation mode:** isolated cloud engineering against the supplied v6.7.8 archive  
**Owner live/browser smokes:** deferred to owner after delivery  
**Paid/provider validation by builder:** forbidden  
**Primary release objective:** Hub must stop presenting structural proxies as product truth. If the UI says an action is available, blocked, reviewable, resolved, priced, or verified, the real production path must agree.

---

# 0. EXECUTIVE PURPOSE

v6.7.8 is a valuable diagnostic checkpoint but is **not** cleared as the Hub contender.

The owner attempted the planned final Artifact Runtime II / Three.js Hub smoke and was blocked **before execution** by a dead owner-facing approval-resolution control:

> `Review unmapped claims`

The source audit found this was not an isolated dead button. It exposed a recurring failure class:

> helper exists → nearby test passes → release claim says PROVEN → actual owner-visible production path is incomplete or semantically wrong.

This release exists to end that pattern.

v6.7.9 must do four things simultaneously:

1. **Repair Hub lifecycle truth and qualification integrity**
   - typed approval blockers;
   - reachable owner actions;
   - task-scoped execution authority;
   - honest diagnostics;
   - one file/output authority;
   - visual hierarchy that communicates real state.

2. **Repair the UI systems that v6.7.8 only partially unified**
   - Mission Control;
   - Accounts / Connections;
   - provider Account pages;
   - Squad capability intelligence;
   - Global Ledger Leaderboard.

3. **Close Alibaba production truth end-to-end**
   - catalog inspection → canonical discovery;
   - exact Tokyo pricing for every production-selectable Alibaba model;
   - real Generate estimates;
   - model-aware Tips;
   - honest controls and stable source layout.

4. **Introduce owner-entered billing reconciliation without corrupting telemetry**
   - provider funds;
   - provider actual spend;
   - LocAI estimated / settled / unresolved spend;
   - deltas remain separate evidence.

The release is done only when the **real production seams** are proven.

---

# 1. CLOUD-SOL EXECUTION DISCIPLINE — DO NOT IMPROVISE AROUND THIS

This plan is intentionally explicit because prior corrective builds have lost time or certified the wrong layer.

## 1.1 Stable workspace, no ephemeral reconstruction

Unpack the supplied archive into a stable rooted cloud workspace such as:

```text
/workspace/LocAI-studio-v6.7.9
```

Do **not** use `/tmp`, disposable overlays, or a workspace that will disappear at a tool/turn ceiling.

Before edits:

1. verify the supplied archive SHA-256 exactly;
2. verify `package.json` is `6.7.8`;
3. verify the archive does not ship `.git`, `node_modules`, or `.locai`;
4. initialize / reuse a local git repository in the stable cloud workspace;
5. create a baseline checkpoint commit before editing;
6. update `BUILD_STATE.md` immediately with:
   - baseline SHA;
   - current checkpoint;
   - completed phases;
   - blockers;
   - one explicit `NEXT ACTION`.

After every major phase below, checkpoint the tree and update `BUILD_STATE.md`.

If tool/turn runway becomes tight:

> **checkpoint first, package the latest stable source checkpoint if necessary, and report the exact next action. Do not restart completed work and do not burn runway rediscovering the tree.**

## 1.2 Start from v6.7.8 only

Do not rebase onto v6.7.7, v6.7.0, v6.6.6.9, or reconstruct older corrective work.

v6.7.8 contains substantial valid work that must be preserved.

Make surgical corrections from this exact baseline.

## 1.3 No paid provider calls

The builder must make **zero paid inference / creative generation calls**.

No live calls to:

- OpenAI;
- Anthropic;
- Google;
- xAI;
- Alibaba;
- Z.ai;
- Kimi;
- DeepSeek;
- any other inference provider.

Use:

- fixtures;
- fake fetch;
- synthetic provider responses;
- request-shape tests;
- component mounts;
- deterministic state-machine tests;
- typecheck;
- build;
- Test Bench.

Owner live smokes remain owner work.

## 1.4 No browser / visual smoke expedition

Do not run a local or cloud browser to “see if it looks right.”

Use:

- current source;
- mounted/local component tests;
- CSS/source inspection;
- deterministic interaction tests.

The owner performs final visual smoke.

For UI work, use:

- `LOCAI_UI_UX_SKILL.md`;
- `LOCAI_DESIGN_SYSTEM.md`;

as living fallback guidance.

Current implementation reality + this plan outrank them.

## 1.5 No general provider re-research

Provider facts already present in source or frozen below should not be rediscovered.

A **narrow exception** is authorized only for:

> a currently production-selectable Alibaba text/image/video model in the existing v6.7.8 roster whose exact Tokyo price is still absent after owner-supplied/frozen facts are restored.

If that exception is needed:

- first-party Alibaba Cloud Model Studio sources only;
- Tokyo / `ap-northeast-1` only;
- current production IDs only;
- pricing only;
- no roster expansion;
- no broad model research;
- no paid calls.

If an exact official Tokyo price still cannot be established, that remote metered model must not remain production-selectable under §10.

## 1.6 Targeted tests first, one broad qualification near the end

Do **not** run the entire suite after every edit.

For each phase:

1. implement;
2. run the smallest affected deterministic tests;
3. checkpoint.

After all source edits:

1. `npx tsc -b --pretty false`
2. one final `npm test`
3. `npm run build`
4. one real Full Release Bench with the v6.7.9 claims and `--promote`
5. package the exact promoted tree.

Do not do a successful no-promote Bench followed by a duplicate promote Bench.

## 1.7 The qualification rule for this release

This is non-negotiable:

> **A helper, store, registry row, CSS class, button presence, wrapper presence, or isolated test cannot satisfy a product claim when the claim is about an owner-visible production action.**

Evidence must cross the production seam named by the claim.

Examples:

- “Review blocker is reachable” → click it and observe the correct inspector/state.
- “Alibaba catalog feeds discovery” → invoke the production catalog action with fake fetch and observe canonical discovery.
- “Connections uses unified panes” → mount the production Connections card and inspect the actual shared surface primitive.
- “Negative prompt parity” → edit/save/restore through the real composer control.
- “Leaderboard is interactive” → production chart selection / camera controls / fallback all operate on the same rows as the table.

No proxy passes.

---

# 2. FROZEN OWNER EVIDENCE FROM THE FAILED HUB SMOKE

The failed Three.js smoke is a regression fixture for v6.7.9.

Diagnostic export:

```text
job: Artifact Runtime II - Last Chance to Smoke
workspaceKind: standalone
status: planned
reviewPolicy: final-output
maxParallel: 2
jobCeilingUsd: 2
allowUnknownSpend: true
execution.environmentId: auto
execution.allowance.preset: balanced
execution.allowance.network: allowlist
execution.allowance.allowedDomains: [registry.npmjs.org]
execution.allowUnknownCost: true
```

Crew:

```text
Lead        Claude Sonnet 5.5      write: false
Implementer GPT-6.1 Sol            write: true
UI / UX     Gemini 3.8 Flash       write: true
```

Plan:

```text
1. Design spec and runtime manifest
2. Vendor Three.js and build artifact
3. Verify artifact offline and polish
```

The job never reached worker execution.

The diagnostic showed:

```text
events:
- plan.started
- plan.ready
- plan.awaiting-approval

findings: []
```

while Mission Control visibly had an approval blocker.

That contradiction itself is now acceptance evidence:

> safe diagnostics must export structured approval blockers / resolver targets whenever approval is blocked.

The same export also carries both:

```text
settings.failover = ask
buildCrew.recoveryPolicy = cost-aware
```

This contradictory persisted/exported truth must be removed. See §6.6.

---

# 3. P0 — HUB APPROVAL GATING MUST BECOME TYPED, HONEST, AND REACHABLE

## 3.1 Root cause — one string array collapses different blocker classes

Current production path:

```text
src/components/HubWorkspace.tsx
  const blockers = planApprovalBlockers(job)
```

Current UI then treats **every blocker** as:

```text
claim unmapped
```

But:

```text
src/utils/hub.ts → planApprovalBlockers(job)
```

aggregates materially different blockers, including at least:

- build-plan claim coverage;
- verification/output-authority problems;
- worker/capability mismatch;
- execution-environment mismatch;
- Repair Bundle / ticket mapping blockers.

The button:

```text
Review unmapped claims
```

then routes only through:

```text
claimCoverageFor(job)?.rows.find(r => r.state === 'unmapped')
```

A Standalone job has no Build From Plan contract, therefore:

```text
claimCoverageFor(job) === null
```

So the production failure is deterministic:

```text
generic blocker
→ mislabeled "claim unmapped"
→ Review button routes only to claim coverage
→ standalone has no claim coverage
→ focus target null
→ owner clicks visible gatekeeper button
→ nothing happens
```

This is a release blocker.

## 3.2 Replace string blockers with typed blockers

Replace the string-only blocker contract with a typed structure conceptually equivalent to:

```ts
type PlanApprovalBlocker =
  | { kind: 'claim-unmapped'; claimId: string; message: string; resolver: 'claim-coverage' }
  | { kind: 'verification'; code: string; message: string; resolver: 'verification' }
  | { kind: 'worker-capability'; taskId?: string; roleId?: string; message: string; resolver: 'crew' }
  | { kind: 'execution-environment'; taskId?: string; roleId?: string; message: string; resolver: 'execution' }
  | { kind: 'repair-mapping'; ticketId?: string; message: string; resolver: 'repair' }
  | { kind: 'other'; code: string; message: string; resolver?: string };
```

Exact names are implementation choice.

Required invariant:

> the state machine and the UI consume the **same typed blocker objects**.

Do not regenerate blocker meaning in JSX with regex or string matching.

## 3.3 Standalone jobs do not inherit claim-mapping UI

A Standalone job with no `settings.buildPlan`:

- has no claim-coverage panel;
- cannot say “claim unmapped”;
- cannot render `Review unmapped claims`;
- may still be blocked for a real capability/execution/verifier reason;
- that real reason must name itself.

Examples:

```text
Blocked · execution environment cannot satisfy offline verification
Review execution requirements
```

or:

```text
Blocked · Implementer cannot satisfy required capability
Review crew
```

## 3.4 Every blocker gets a real resolver

For every typed blocker:

- render a concise blocker summary;
- render a resolver action only if that action exists;
- clicking it must navigate/open/focus the correct real inspector;
- if no owner action can resolve it, the UI must say so and not render a fake button.

Examples:

| Blocker | Resolver |
|---|---|
| claim-unmapped | Claim Coverage panel focused to exact claim |
| worker-capability | Crew tab / exact seat |
| execution-environment | Run Setup / execution details focused |
| verification | Verification / requirements inspector |
| repair-mapping | Repair bundle / ticket mapping |
| policy/authority | exact authority control |
| non-owner-resolvable | informative blocked state, no fake action |

## 3.5 Approval summary language must match gate truth

Current unconditional:

> `Ready for approval`

is invalid while blockers exist.

Required states:

```text
Ready for approval
Blocked before approval
Plan changed — review required
Running
Paused safely
Needs your review
Complete
```

No contradictory paired messages.

## 3.6 Approve & Run must have one semantic meaning

When no blocker exists:

> **Approve & Run** authorizes the planned execution under the existing job envelope.

It must not then pop up new approvals for:

- already-authorized Unknown spend;
- already-authorized bounded execution environment;
- already-authorized recovery;
- ordinary continuation.

New owner interruption is only allowed for:

- genuinely new authority;
- a policy boundary not already granted;
- meaningful human judgment;
- a hard spend/policy boundary.

---

# 4. P0 — REAL INVERSE BUTTON HONESTY / ACTION REACHABILITY

## 4.1 Root cause

`tests/ui-honesty/lifecycle-actions.tsx` currently verifies critical actions largely by **presence**:

```text
data-approve-plan exists
data-run-job exists
stop exists
```

The release then claimed:

```text
hub.action_reachability.critical
```

as PASS.

That is not reachability.

## 4.2 Redefine the qualification claim

For every critical owner-facing lifecycle action, the test must:

1. mount the real production component/state;
2. locate the actual rendered control;
3. invoke the real click/keyboard handler;
4. observe the expected production consequence;
5. prove the result is meaningful.

Valid consequences include:

- state transition;
- inspector opened/focused;
- modal opened;
- task queued;
- run started;
- stop requested;
- revision state created;
- archive state changed;
- artifact opened;
- package download handler reached;
- deterministic refusal with the correct reason.

Button existence alone is insufficient.

## 4.3 Critical actions in scope

At minimum:

- Approve & Run;
- blocker-review/resolution actions;
- Run;
- Resume;
- Stop;
- Diagnostics;
- Archive;
- Revise setup;
- Revise plan;
- Review;
- Accept;
- Accept + Final Review;
- Reject;
- Revise;
- Open artifact / preview;
- Download job package;
- candidate release ZIP action where applicable.

## 4.4 Gate-resolution test matrix

Add explicit tests for:

### Standalone generic blocker
- no build plan;
- one non-claim approval blocker;
- no “claim unmapped” copy;
- resolver click opens correct target;
- Approve remains disabled until resolved.

### Build From Plan unmapped claim
- real build-plan claim;
- `Review unmapped claims` appears;
- click focuses exact claim row;
- after mapping, blocker disappears;
- Approve becomes reachable.

### Execution blocker
- execution mismatch;
- click opens execution authority/requirements;
- no claim language.

### Capability blocker
- worker/model mismatch;
- click opens crew / seat;
- no claim language.

### No blockers
- Approve & Run actually calls approval + real run entrypoint once.

## 4.5 Qualification artifact wording

Rename or tighten existing claims so they cannot overstate evidence.

If a test proves visibility, call it visibility.

Only the interaction tests above may satisfy:

```text
hub.action_reachability.*
ui.button_honesty.*
```

---

# 5. P0 — TASK-SCOPED EXECUTION AUTHORITY FOR THE “ANYTHING MACHINE”

## 5.1 Root cause

Execution network authority is currently substantially **job-global**.

Tasks can independently require shapes such as:

```text
packageInstall: true
node: true
shell: true
network: none
```

The Three.js smoke naturally requires:

```text
Build task:
  retrieve/vendor Three.js from package registry

Verify task:
  prove final artifact works offline
```

One global network choice cannot truthfully mean both:

```text
allow npm build dependency
```

and:

```text
verification environment has zero network
```

The current “Node package registry” UI is therefore a narrow solution-shaped permission exposed to the owner.

That violates the Hub north star:

> “Give me [deliverable].” → “Approve & Run.” → Hub figures out normal implementation plumbing.

## 5.2 Separate build-time dependency egress from artifact runtime egress

Introduce a task-scoped execution requirement/authority result.

Conceptually:

```ts
type TaskExecutionAuthority = {
  environmentId: string;
  shell: boolean;
  packageInstall: boolean;
  dependencyEgress: 'none' | 'bounded-registry';
  resolvedDestinations: string[];
  runtimeNetwork: 'none' | 'allowlist';
};
```

Exact shape is implementation choice.

Critical semantic distinction:

```text
dependency retrieval during build ≠ returned artifact runtime network access
```

## 5.3 Dependency registry resolution is host policy, not owner trivia

Do not require the owner to know that Three.js comes from npm.

The planner/task requirements already know:

```text
node + packageInstall
```

The deterministic execution resolver should map that to the appropriate bounded package registry when the owner has granted the generic execution envelope.

For this release:

- Node package install → canonical npm registry authority;
- no arbitrary CDN;
- no arbitrary internet;
- no runtime network for the returned artifact when the task requires offline operation.

If Python/package-manager support is already present in the execution abstraction, use the same generic resolver pattern. Do not broaden this release into a package-manager framework project.

## 5.4 User-facing execution control becomes intent-level

The default Hub setup should talk in product terms, not npm terms.

Preferred grammar:

```text
Execution
  Balanced
  Hub may retrieve normal build dependencies from bounded registries.
  Returned artifacts obey their own runtime-network contract.
```

Advanced diagnostics may show:

```text
Resolved build egress:
  registry.npmjs.org

Verification runtime:
  network off
```

Do not make the owner pre-author package ecosystems one by one for normal work.

## 5.5 Per-task isolation must be real

A verification task that declares `network:none` must execute under an environment/session where network is actually off, even if an earlier build task used bounded dependency egress.

Do not “verify offline” by merely checking HTML strings while the environment still has network authority.

## 5.6 Preserve hard authority boundaries

This does **not** authorize:

- arbitrary outbound network;
- browser/computer use;
- provider credentials;
- new paid calls;
- cross-job filesystem access.

Existing owner authority remains the ceiling.

---

# 6. P0/P1 — HUB DIAGNOSTICS, RECOVERY, AND STATE TRUTH

## 6.1 Approval blockers must be exported

Safe diagnostics must include:

```text
approval.blocked: true/false
approval.blockers:
  - kind
  - safe code
  - safe message
  - task/role/claim reference if applicable
  - resolver target
```

No prompts/secrets.

A job visibly blocked before approval may not export:

```text
findings: []
```

with no blocker evidence.

## 6.2 Export the authority that actually governs execution

The diagnostic record must show:

- job execution envelope;
- task-scoped resolved execution authority;
- dependency egress;
- runtime network;
- whether Unknown spend is approved;
- whether execution cost may be Unknown.

## 6.3 Failover/recovery truth has one authority

v6.7.8 can export:

```text
settings.failover = ask
buildCrew.recoveryPolicy = cost-aware
```

for the same job.

That is not acceptable.

Choose one canonical recovery authority.

Preferred:

```text
settings.buildCrew.recoveryPolicy
```

Legacy `settings.failover` may remain only as:

- migrated historical input; or
- derived compatibility display.

It must not remain a second active truth.

Diagnostics must never export contradictory active policies.

## 6.4 Recovery remains automatic inside granted authority

Preserve the intended Hub behavior:

- durable checkpoints;
- same-workspace resume;
- stale sandbox recreation from canonical checkpoint;
- replacement worker uses its own real execution-seat identity;
- cost/timing/tools/receipts/provenance belong to the actual attempt;
- ordinary recoverable failures do not bounce back to owner.

## 6.5 Unknown spend policy stays Hub-specific

Hub already has an explicit Unknown-spend owner authority.

Preserve it.

If owner approved:

```text
allowUnknownSpend = true
```

then Unknown runtime/provider exposure is:

- telemetry;
- unresolved exposure;
- not a failure;
- not a new popup.

Hard ceiling still stops enforceable known spend where applicable.

---

# 7. P1 — MISSION CONTROL COMPOSITION / POLISH PASS

This section is not optional visual cleanup. The UI must make lifecycle truth legible.

## 7.1 Draft layout — preserve two independent vertical stacks

Root cause:

```css
.hub-composer-main > .nj-column {
  display: contents;
}
```

followed by shared grid-row placement.

That destroys the intended independent left/right columns.

Required repair:

- restore the real `.nj-column` containers as flex/grid stacks;
- left column:
  - Sources & context
  - Build From Plan
- right column:
  - Run setup
  - Resilience / Build Crew
- expanding Run Setup must not push Build From Plan downward;
- each column grows independently;
- responsive collapse may stack the columns at narrow widths.

Do not create another shared-row workaround.

## 7.2 Crew card information architecture

Current order:

```text
Provider
Execution environment
Model
```

is wrong.

Required order:

```text
Role
Provider
Model

Capabilities   (quiet factual subscript / status)
Tools & access (real interactive controls)
Model controls
Brief
```

### Capability facts

Examples:

- Audio input;
- Image input;
- structured output;
- Hosted Shell eligible;
- execution environment available.

Capabilities are **not selectable buttons**.

Render them as quiet factual text/subscript/status.

### Tools / access

Examples:

- Shell;
- Web;
- Code;
- File Search;
- Computer;
- app/file tools.

These may be interactive where the owner can actually change them.

Do not style passive capability facts like clickable tool pills.

Do not render giant full-width `Audio input` / `Files` cards beside tiny tool chips.

## 7.3 Mission action hierarchy

v6.7.8 deliberately forces non-primary actions transparent.

Remove that override.

Required visual hierarchy:

- **Execute / Approve & Run** — strongest, darkest/black action when enabled;
- primary destructive action — danger treatment where appropriate;
- Diagnostics / Archive / Revise / Review — filled secondary glass/surface controls;
- disabled — visibly disabled without losing label legibility.

Must work in light and dark themes.

Use one shared Mission action primitive.

No page-local one-off button styling.

## 7.4 Spend Details placement

Move `Spend details` beside the plan economics summary:

```text
3 tasks · est ≈ $0.52 (incomplete) · Final artifact   [Spend details]
```

The large header spend strip already owns:

- settled;
- live burn;
- headroom;
- role allocation.

The plan-summary cluster owns:

- plan estimate;
- incompleteness;
- estimate detail.

No duplicate top-level cost controls.

## 7.5 Approval blocker prominence

When approval is blocked, the blocker UI is a gate.

It must be more prominent than a tertiary text link.

Render:

- blocker summary chip/panel;
- exact reason;
- one clear resolver action;
- Approve & Run disabled with the same reason.

Do not visually bury the action required to continue.

## 7.6 One Job Files / Outputs authority

Current Mission Control contains both:

```text
Job files / Outputs
```

and a separate:

```text
Files written
```

presentation.

Unify them.

One durable `Job Files / Outputs` authority should represent each file with state such as:

```text
declared output
working/intermediate
artifact member
verification evidence
unbound
historical revision
```

No orphan file islands elsewhere in the side rail.

The owner should never wonder why a job file sits outside the output authority.

---

# 8. P1 — ACCOUNTS / CONNECTIONS: ONE REAL VISUAL SYSTEM

## 8.1 Root cause

Operator widgets use the newer surface stack:

```text
WidgetBoard
→ pane-glass
→ account-pane
```

but `Connections.tsx` still renders legacy:

```tsx
<article className="connection-card">
```

with a separate old background/border material.

The same page therefore contains multiple surface technologies.

## 8.2 Shared Account surface primitive

Create/reuse one Account surface primitive for:

- Connections provider cards;
- Provider Account sections;
- Account operator widgets.

The shared primitive owns:

- surface material;
- border;
- radius;
- spacing;
- typography hierarchy;
- light/dark behavior;
- hover/focus where relevant.

Provider accent may tint identity.

Provider accent must **not** create a separate opaque card system.

## 8.3 Alibaba Account page is the accepted visual reference

Alibaba / DeepSeek / Z.ai use the newer `ProviderAccountPage` grammar.

GPT / Claude / Gemini / Kimi / xAI still contain bespoke legacy interiors.

v6.7.9 must migrate their **visual chassis** to the Alibaba-era grammar:

- page heading;
- concise subtitle;
- section title scale;
- metadata typography;
- fact rows;
- compact actions;
- model rows;
- balance / finance presentation;
- diagnostics;
- Work Log;
- API Console.

Provider-specific content remains provider-specific.

Do not flatten all providers into identical information.

Unify composition and typography.

## 8.4 No “wrapper parity” qualification

A page does not qualify merely because `.account-pane` exists somewhere above legacy content.

Mounted tests must inspect the real production card/section classes/primitives used by:

- Connections;
- xAI Account;
- OpenAI Account;
- Gemini Account;
- Anthropic Account;
- Kimi Account;
- Alibaba Account.

---

# 9. P1 — ALIBABA CATALOG / DISCOVERY PRODUCTION WIRING

## 9.1 Root cause

`AlibabaProfileManager.inspect()` successfully:

- fetches `/api/v1/models`;
- shows raw response;
- records profile validation;
- records `lastModelSweep`;

but does **not** feed the successful raw catalog into canonical discovery.

Existing tests separately call:

```ts
recordRawCatalog('alibaba', fixture)
```

which proves the store but not the production button.

## 9.2 Production fix

On successful trusted Alibaba catalog fetch:

```text
fetch catalog
→ normalize raw provider model facts
→ recordRawCatalog('alibaba', normalized)
→ canonical New Models / discovery lifecycle
```

Still preserve:

```text
provider availability ≠ LocAI support
```

Catalog inspection must **not** auto-qualify models.

It only records discovery evidence.

## 9.3 Production-path deterministic proof

Mount/call the real Alibaba Inspect Catalog action with fake fetch.

Assert:

- request uses configured regional workspace;
- successful response is rendered;
- raw IDs enter canonical discovery;
- already-supported IDs remain supported;
- unknown IDs become New / Unqualified;
- no production picker gains the unknown ID;
- provider error remains visible and does not create “all known” success.

Do not satisfy this claim by manually calling `recordRawCatalog()` from the test.

---

# 10. P0/P1 — EXACT PRICING POLICY: NO UNKNOWN PRICE ON NORMAL INTERACT / GENERATE PRODUCTION MODELS

## 10.1 Surface policy

For **remote metered production-selectable models** on:

- Interact;
- Generate;

pricing is part of the qualification contract.

A normal production-selectable exact model must have:

```text
exact dated price authority
```

for the units LocAI exposes.

If exact pricing is missing:

- do not display `$0.00`;
- do not silently borrow sibling pricing;
- do not leave the model selectable with a mysterious `Unknown`;
- either retrieve/freeze the exact current price under the narrow authority in §1.5 or remove/block that model from normal production selection until pricing is qualified.

Local/not-metered models use explicit:

```text
not metered
```

not Unknown.

Hub is the exception because execution/runtime costs can legitimately remain unresolved and the owner has an explicit Unknown-spend authority.

## 10.2 Preserve exact Alibaba Tokyo text prices already in source

Do not re-research these:

```text
qwen3.8-max         input $1.65 / MTok   output $4.951 / MTok
qwen3.8-flash       input $0.113 / MTok  output $0.382 / MTok
qwen3.8-omni-flash  input $0.113 / MTok  output $0.382 / MTok
qwen3.7-plus        input $0.276 / MTok  output $1.101 / MTok
qwen3.7-flash       input $0.028 / MTok  output $1.101 / MTok
```

These are current Tokyo-scoped production facts for this release.

## 10.3 Preserve existing Tokyo creative pricing already in source

Current exact source values include:

### Qwen Image 3.0

```text
input reference/edit image:
  1K $0.002750
  2K $0.002750

output image:
  1K $0.024754
  2K $0.024754
```

### Qwen Image 3.0 Pro

```text
input reference/edit image:
  1K $0.002750
  2K $0.002750

output image:
  1K $0.034380
  2K $0.068761
```

### Wan 3.0 Video

```text
480p  $0.041256 / sec
720p  $0.082513 / sec
1080p $0.165025 / sec
```

### Wan 3.0 Video Prime

```text
480p  $0.063600 / sec
720p  $0.127199 / sec
1080p $0.254399 / sec
```

### Wan 2.7 I2V

```text
720p  $0.086012 / sec
1080p $0.143353 / sec
```

## 10.4 Restore owner-supplied Qwen Image 2.1 Pro Tokyo price

The prior frozen build plan dropped a fact the owner had supplied from first-party Alibaba console evidence.

Restore:

```text
qwen-image-2.1-pro
Tokyo / ap-northeast-1
$0.035333 / image
```

Do not leave this current production model Unknown.

## 10.5 Current Alibaba roster is intentionally bounded

Do not add more Alibaba models merely because the provider catalog returns them.

Preserve the existing curated production roster unless this plan explicitly changes one.

Discovery may know additional IDs.

Production support remains qualified-only.

## 10.6 Pricing ingestion naming/architecture

`ingestProviderApiPricing()` is currently generic in name but effectively xAI-specific.

Repair the abstraction:

```text
provider pricing adapter
→ canonical pricing registry
```

Provider adapters may parse explicit API price facts only when their endpoint actually contains them.

Do not make Alibaba `/api/v1/models` invent pricing if that response contains none.

---

# 11. P1 — ALIBABA GENERATE: REAL ESTIMATES, MODEL-NEUTRAL HEADERS, USEFUL TIPS

## 11.1 Composer must show numeric pricing when computable

Current footer copy such as:

> `published pricing available; settlement follows provider usage`

is not an estimate.

For exact-priced selected models, Generate must expose useful preflight economics.

### Image formula

Where pricing is per input/reference image + output image:

```text
estimated cost =
(reference count × exact input-image rate for selected tier)
+
(output count × exact output-image rate for selected tier)
```

If the selected `auto` size spans multiple exact price tiers, show:

```text
estimated range
```

not Unknown.

After provider response resolves the exact billed tier, settle actuals normally.

### Flat per-image formula

For Qwen Image 2.1 Pro:

```text
output count × $0.035333
```

plus any separately priced input unit only if the exact first-party contract says it is separately billed.

Do not invent an input fee.

### Video formula

For fixed duration:

```text
rate/sec × requested billable duration basis
```

Use each model contract's actual billing basis already recorded in source.

For Smart Duration:

- show exact `$ / sec`;
- show a bounded range when provider min/max duration is known;
- do not show Unknown merely because final seconds are provider-selected.

## 11.2 Composer estimate placement

Estimate belongs near the selected model / Generate action.

Examples:

```text
Est. ≈ $0.0688 · 2 outputs
```

or:

```text
$0.0825/sec · Smart duration
```

or:

```text
Est. $0.03–$0.07 · Auto size
```

The side rail Session Spend remains actual LocAI ledger spend.

## 11.3 Model-neutral space subtitles

Remove hard-coded model-specific subtitles such as:

> `Qwen Image 3.0 — edit with 1–3 ordered source images`

from a space where another selected model may support 10 references.

Use model-neutral space-level copy.

Examples:

```text
Alibaba image generation and editing · controls adapt to the selected model
```

```text
Alibaba video generation, continuation and editing · controls adapt to the selected model
```

Exact selected-model limits live in model-aware Tips / controls.

## 11.4 Model-aware Tips

Tips must answer the questions the UI creates.

For Qwen Image models, explain when applicable:

- reference count;
- output count;
- size limits;
- negative prompt support;
- prompt enhancement;
- enhancement mode;
- enhanced reasoning / provider thinking;
- remote result TTL;
- Gallery filing / local canonical asset;
- pricing basis.

For Wan models, explain:

- current task family;
- source/media requirements;
- duration;
- resolution;
- audio behavior;
- prompt enhancement;
- edit/extend semantics;
- pricing basis;
- remote result TTL / local Gallery.

Tips must be generated from exact selected-model capability/contract data, not a hard-coded neighboring model.

## 11.5 Rename obscure provider-native controls

Current labels:

```text
Prompt extension
Extend · direct/agent
Thinking
```

are too ambiguous.

Preferred user-facing language:

```text
Prompt enhancement
Enhancement mode · Direct / Agent
Enhanced reasoning
```

Tips explain:

- prompt enhancement rewrites/enriches the submitted prompt;
- `Direct` vs `Agent` refers to provider prompt-enhancement mode;
- this is not canvas/image extension;
- enhanced reasoning is provider-side prompt/generation reasoning, not user-visible chain-of-thought;
- when the provider contract requires prompt enhancement for enhanced reasoning, the UI enforces that dependency.

Preserve exact wire-field names internally.

## 11.6 Stable source-well geometry

Reference/source wells must remain **left-anchored** across model selection.

Model selection may change:

- number of wells;
- labels;
- allowed media;
- limits;
- validation.

It must not move the source region from left to right because the conditional child count changed.

The work surface should be spatially stable.

---

# 12. P1 — SHARED NEGATIVE-PROMPT EXPERIENCE

## 12.1 Global rule

If an exact generative model natively supports a negative prompt:

> render the standard secondary negative-prompt composer field with the same save/restore behavior.

If it does not support negative prompt:

> do not render the field.

No provider-specific tiny-input improvisation.

## 12.2 Veo

`GeminiVideo.tsx` already carries `negativePrompt` into the request.

The UI must use the same split composer treatment as Alibaba.

Required:

- visible negative prompt field;
- optional;
- saved negative-prompt support;
- restore from prompt/history where applicable;
- model-gated visibility;
- no duplicated rail-only tiny input.

## 12.3 Shared behavior

Prefer one shared negative-prompt composer primitive / saved-prompt hook.

Do not create separate Alibaba and Gemini persistence logic.

---

# 13. P1 — BILLING & RECONCILIATION WITHOUT CORRUPTING TELEMETRY

Provider balance is not telemetry.

Provider actual spend is not a replacement for LocAI call receipts.

v6.7.9 introduces a local evidence layer for reconciliation.

## 13.1 Three independent financial truths

### A. Provider funds snapshot

Owner-entered or provider-reported account funding.

Examples:

```text
xAI API prepaid credits     $8.29  provider API
xAI owner console total    $42.50  owner entered
```

Never silently combine them.

### B. Provider actual-spend snapshot

Owner enters the actual provider-console spend for a defined period.

Example:

```text
xAI
period: 2026-10-01 → 2026-10-05
provider actual: $7.42
source: owner console
```

### C. LocAI accounting

Preserve:

- estimate;
- known subtotal;
- settled/derived actual;
- unresolved exposure;
- request receipts.

Do not overwrite LocAI history with provider actuals.

## 13.2 Suggested local data model

Conceptually:

```ts
type ProviderFinanceSnapshot = {
  id: string;
  provider: string;
  accountScope?: string;
  region?: string;
  kind: 'funds' | 'actual-spend';
  amountUsd: number;
  source: 'owner-console' | 'provider-api';
  periodStart?: number;
  periodEnd?: number;
  capturedAt: number;
  note?: string;
};
```

Exact implementation may differ.

Persist locally.

No provider upload.

## 13.3 Account page UX

Each provider Account page gets a compact:

> **Billing & reconciliation**

pane using the shared Account visual system.

Show:

- provider API balance if available, with exact scope wording;
- owner-entered funds;
- latest owner-entered provider actual spend;
- date/period/source;
- edit/history affordance.

For xAI:

> `Provider API · prepaid credits only`

must remain explicit.

Owner-entered “war chest” is a separate row.

## 13.4 Global Ledger Spend integration

Add a compact reconciliation section inside **Spend**.

Do not add a giant new top-level dashboard unless needed.

For selected provider/period show:

```text
Provider actual         $7.42
LocAI estimated         $7.18
LocAI settled/derived   $7.31
Delta vs provider       -$0.11
Unresolved exposure     $0.00
```

When no owner/provider actual exists:

```text
Provider actual: Not recorded
```

not `$0.00`.

## 13.5 Do not use provider balances as execution telemetry

Balances are informational funding snapshots.

They do not:

- grade model quality;
- replace receipts;
- automatically authorize spend;
- automatically stop Hub.

A future governor may use them only through an explicit policy.

## 13.6 Retire destructive “set all-time spend” semantics

Do not overwrite LocAI's accumulated ledger with an owner-entered provider number.

Migration may preserve legacy values, but new reconciliation keeps both truths.

---

# 14. ROADMAP PULL-FORWARD — CAPABILITY QUERY LENS IN HUB → SQUAD

LocAI already has capability registries / profiles.

Do **not** create another registry.

The useful runway item is a canonical **query interface** over existing truth.

## 14.1 Query authority

Create a shared query API conceptually equivalent to:

```ts
queryModelCapabilities(requirements, context)
```

or:

```ts
eligibleModelsFor(requirements, context)
```

It reads existing:

- model profiles;
- exact contracts;
- provider capability facts;
- LocAI adapter support;
- pricing authority;
- lifecycle;
- region;
- surface eligibility;
- tool support.

It does not copy those facts into a second database.

## 14.2 Squad UI — elegant Capability Lens, not another white slab

Place capability intelligence in **Hub → Squad**.

Do not dump a giant new widget into the page.

Preferred interaction:

- compact `Capabilities` / `Capability lens` control in the existing Squad local header / recommendation area;
- opens an integrated drawer, inspector, or contextual pane;
- remains visually subordinate to the core Squad workspace;
- uses the current glass/technical language;
- no massive empty card.

Useful interactions:

- search exact model;
- choose task/capability requirements;
- show eligible models;
- inspect exact limits;
- show `true / false / unknown`;
- show price authority;
- show region / surface eligibility;
- show provider fact vs LocAI adapter support distinctly.

This is read-only intelligence in v6.7.9.

Do not turn it into the future governor.

## 14.3 Unknown capability remains honest

Unknown capability:

- never silently counts as supported;
- may be shown as unverified;
- may not auto-qualify a model.

This query lens is also a diagnostic surface for future governor readiness.

---

# 15. GLOBAL LEDGER LEADERBOARD — REBUILD AS A REAL EVIDENCE CONSTELLATION

The current Leaderboard visualization is functionally correct in one important sense:

> charts use the same rows as the table and do not create a second scoring authority.

Preserve that.

Visually, it is not good enough.

## 15.1 Current limitation

`LedgerCharts.tsx` currently renders a basic 2D SVG scatter with:

```text
fixed W = 640
simple axes
small dots
small legend
limited selected label
```

The page then places it inside a large work surface, producing an underdeveloped chart with excessive dead area.

The table below is also too small for the amount of evidence it carries.

## 15.2 Replace LeaderboardScatter with an interactive 3D evidence constellation

This is intentional current-era runway toward the future TAI spatial language.

Add `three` as a normal bundled application dependency.

Rules:

- no CDN;
- no runtime network dependency;
- no `react-three-fiber` unless already required elsewhere;
- keep implementation bounded to the Leaderboard visualization;
- no broad app rendering rewrite.

Component concept:

```text
LeaderboardEvidenceConstellation
```

## 15.3 Data authority remains unchanged

The 3D view receives the exact same filtered `LeaderboardRow[]` used by the table.

It may compute only display coordinates / normalization.

It must not:

- recompute performance;
- recompute confidence;
- reprioritize models;
- invent missing values;
- turn Unknown into zero.

## 15.4 3D mapping

Preserve the existing selectable evidence lenses.

For each current lens:

### Sample strength vs performance

```text
X = confidence
Y = performance
Z = observed task volume (log-scaled)
```

### Cost / task vs verifier pass

```text
X = cost/task
Y = verifier pass
Z = confidence
```

### Cost / success vs first pass

```text
X = cost/success
Y = first-pass rate
Z = confidence
```

### Time / success vs accepted outcome

```text
X = time/success
Y = owner acceptance
Z = confidence
```

Unknown on a required axis:

- remains listed as not plotted;
- never plotted at zero.

## 15.5 Visual encoding

At minimum:

- provider = node color;
- sample/evidence strength = node scale / halo strength;
- selected model = stronger focus ring / label;
- ineligible under active hard need = visibly de-emphasized, not deleted unless filter requires;
- axes have real labels;
- depth grid / reference planes aid orientation;
- tooltip/inspector shows exact values.

No meaningless decorative particles.

## 15.6 Interaction

Support:

- hover/focus;
- click to select;
- keyboard-selectable legend/model list;
- drag to orbit within sensible bounded angles;
- bounded wheel/pinch zoom;
- reset-camera control;
- expand-to-large/full-workspace control.

Do **not** auto-spin.

Do not make the owner fight a 3D camera.

A gentle limited orbit is enough to make the evidence spatial and inspectable.

## 15.7 Accessibility / fallback

When:

- WebGL unavailable; or
- reduced-motion / reduced-effects policy requires;

render an improved 2D SVG fallback using the same rows.

Keyboard / screen-reader access must remain available through:

- legend;
- selected-model inspector;
- table.

## 15.8 Selected-model evidence inspector

Selection should expose at a glance:

- model;
- provider;
- task sample;
- evidence strength;
- completion;
- first pass;
- verifier;
- accepted outcome;
- artifacts;
- repairs;
- retries/fallbacks;
- time/success;
- cost/success;
- spend.

The visualization must impart meaning without forcing table reading.

## 15.9 Table below gets room to breathe

Increase table usability:

- larger type;
- more row height;
- sticky header;
- sticky Model column where practical;
- aligned numeric columns;
- horizontal scroll where needed;
- no compressed tiny text merely to fit everything;
- full-width work surface;
- enough vertical space to compare several models at once.

Preserve all current evidence columns.

## 15.10 Size control

Keep owner-adjustable size, but redefine it meaningfully:

```text
Compact   = useful, not postage stamp
Standard  = default evidence workspace
Expanded  = large analysis view
```

Expanded should materially increase both chart and table working area.

---

# 16. QUALIFICATION REPAIR — TEST THE THING THE CLAIM NAMES

This section is release-critical.

## 16.1 Required new/updated deterministic suites

### Hub typed blockers / owner action reachability

Production mount:

- standalone non-claim blocker;
- build-plan unmapped claim;
- execution blocker;
- capability blocker;
- no blocker;
- click actual resolver;
- click actual approve/run.

### Hub task-scoped execution

Synthetic Three.js-style plan:

```text
task A: node + packageInstall + bounded dependency retrieval
task B: offline verification network:none
```

Prove:

- task A resolves npm registry only;
- task B gets network off;
- owner did not manually select npm;
- artifact runtime contract remains offline.

### Hub diagnostics

Prove export includes:

- approval blockers;
- resolver;
- task-scoped execution authority;
- no secrets;
- one canonical recovery policy.

### Hub draft layout

Mounted DOM/source contract proving:

- two real `.nj-column` containers remain;
- Run Setup expansion does not share a CSS grid row with Build From Plan;
- no `display:contents` regression on the column containers.

### Mission action hierarchy

Source/mount contract:

- primary execute/approve class;
- secondary filled action class;
- no blanket transparent override.

### Job Files / Outputs

Mount:

- declared output;
- working file;
- unbound file;
- artifact member;

all appear under one authority.

No separate `Files written` island.

## 16.2 Accounts

Mount actual production:

- Connections provider card;
- Alibaba Account;
- xAI Account;
- Anthropic Account;
- OpenAI Account;

and assert they use the shared Account surface/chassis primitive.

Do not pass by checking an ancestor wrapper only.

## 16.3 Alibaba discovery

Fake `/api/v1/models` through the production Inspect Catalog action.

Assert canonical discovery store update.

## 16.4 Pricing

Prove:

- Qwen Image 2.1 Pro exact Tokyo row exists;
- existing Tokyo text rows remain exact;
- current production Alibaba Generate roster contains no exact selectable model with Unknown pricing;
- current Interact exact model roster contains no remote metered production model with Unknown pricing;
- unknown future/discovery IDs remain unselectable.

## 16.5 Generate estimates

Mounted/local calculations:

- Qwen Image 3.0 references + outputs;
- Qwen Image 3.0 Pro 1K vs 2K;
- Qwen Image 2.1 Pro output count;
- Wan fixed duration;
- Wan Smart Duration rate/range;
- no `$0.00` substitution;
- footer/rail estimate updates when model/settings change.

## 16.6 Tips / header / control semantics

Mount model changes:

- space subtitle remains model-neutral;
- Tips change with selected model;
- Qwen 2.1 reference count does not display Qwen 3.0 limit;
- Prompt enhancement / mode / enhanced reasoning text is model-aware;
- source wells remain left-anchored.

## 16.7 Negative prompt

Veo:

- field renders only when supported;
- split composer control;
- save negative;
- restore negative;
- serialized request receives exact value.

Alibaba:

- existing save behavior preserved.

## 16.8 Billing & reconciliation

Prove:

- owner funds snapshot does not alter telemetry;
- provider actual spend does not overwrite LocAI settled spend;
- xAI provider API prepaid balance and owner total may coexist;
- Global Ledger delta is derived from separate records;
- missing provider actual renders Not recorded.

## 16.9 Squad capability lens

Prove:

- reads existing registry/profile truth;
- no second capability database;
- known true/false/unknown preserved;
- filter query returns only eligible exact profiles;
- price authority included;
- UI opens contextually and can close without affecting Squad state.

## 16.10 Leaderboard 3D

Use deterministic component tests / WebGL mock boundary.

Prove:

- same rows feed chart and table;
- each lens maps correct fields;
- Unknown rows are not plotted at zero;
- select chart node → selected evidence inspector/table row;
- reset camera works;
- expanded mode works;
- 2D fallback works;
- reduced-motion/effects fallback works;
- no second ranking/scoring authority.

No screenshot testing required.

---

# 17. FINAL DETERMINISTIC QUALIFICATION SEQUENCE

After all source edits and targeted suites are green:

1. `npx tsc -b --pretty false`
2. `npm test`
3. `npm run build`

Run each once after final source edits.

Then run one real Full Release Bench with `--promote`.

The v6.7.9 plan itself must be the final current build contract/addendum for this release.

If Bench fails:

- do not package as release;
- fix only named unproven/contradicted claims;
- rerun smallest affected suites;
- rerun promoting Bench.

If Bench passes:

- do not edit source after promotion except package-only metadata that the release flow explicitly permits.

---

# 18. MACHINE-READABLE v6.7.9 CLAIMS

Store/append these claims in the normal v6.7.9 qualification contract format.

```yaml
release: "6.7.9"
schema: "locai-build-claims-v1"

claims:
  - id: hub.approval.typed_blockers
    required: true
    evidence: [production-callsite, production-behavior]

  - id: hub.approval.resolver_reachability
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.approval.standalone_no_fake_claim_gate
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.action_reachability.semantic
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.execution.task_scoped_egress
    required: true
    evidence: [production-callsite, production-behavior]

  - id: hub.execution.offline_verification_isolated
    required: true
    evidence: [production-callsite, production-behavior]

  - id: hub.diagnostics.approval_truth
    required: true
    evidence: [production-behavior]

  - id: hub.recovery.single_policy_authority
    required: true
    evidence: [production-callsite, production-behavior]

  - id: hub.ui.draft_columns_independent
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.ui.crew_information_hierarchy
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.ui.mission_action_hierarchy
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.ui.plan_spend_cluster
    required: true
    evidence: [production-mount]

  - id: hub.files.single_authority
    required: true
    evidence: [production-mount, production-behavior]

  - id: accounts.connections.shared_surface
    required: true
    evidence: [production-mount]

  - id: accounts.provider_chassis.unified
    required: true
    evidence: [production-mount]

  - id: alibaba.discovery.production_catalog_path
    required: true
    evidence: [production-callsite, production-behavior]

  - id: pricing.alibaba.qwen_image_21_tokyo_exact
    required: true
    evidence: [production-callsite, production-behavior]

  - id: pricing.interact_generate.no_unknown_selectable
    required: true
    evidence: [production-behavior]

  - id: generate.alibaba.numeric_estimates
    required: true
    evidence: [production-mount, production-behavior]

  - id: generate.alibaba.model_neutral_header
    required: true
    evidence: [production-mount]

  - id: generate.alibaba.model_aware_tips
    required: true
    evidence: [production-mount, production-behavior]

  - id: generate.alibaba.source_wells_stable
    required: true
    evidence: [production-mount]

  - id: generate.negative_prompt.shared_behavior
    required: true
    evidence: [production-mount, production-behavior, wire-request]

  - id: billing.reconciliation.separate_truth
    required: true
    evidence: [production-callsite, production-behavior]

  - id: squad.capability_query.existing_authority
    required: true
    evidence: [production-callsite, production-mount, production-behavior]

  - id: ledger.leaderboard.3d_evidence_truth
    required: true
    evidence: [production-mount, production-behavior]

  - id: ledger.leaderboard.accessible_fallback
    required: true
    evidence: [production-mount, production-behavior]

  - id: ledger.leaderboard.table_readability
    required: true
    evidence: [production-mount]

  - id: qualification.no_proxy_pass
    required: true
    evidence: [production-behavior]
```

---

# 19. DOCUMENTATION / RELEASE NOTES

Update in place:

- `BUILD_STATE.md`;
- current master Start Here document;
- `LOCAI_HISTORY`;
- `LOCAI_CODEMAP`;
- v6.7.9 release notes/changelog;
- Releases page;
- current Hub architecture / execution docs;
- pricing provenance / coverage docs;
- Accounts / reconciliation docs;
- owner smoke checklist;
- qualification docs.

Document explicitly:

## Hub

- approval blockers are typed;
- resolver actions map to real states;
- task-scoped build dependency egress is distinct from artifact runtime network;
- Unknown spend remains a Hub policy;
- diagnostics include approval blocker truth;
- action reachability means interaction, not visibility.

## Pricing

- normal production Interact/Generate models have exact pricing authority;
- Unknown remote pricing is not production-selectable;
- Hub execution can still have Unknown exposure under owner authority.

## Accounts

- provider balances / owner balances / provider actual spend / LocAI ledger are separate evidence;
- provider funds do not alter telemetry.

## Capability Lens

- view over existing authority, not a new registry;
- no production routing/governor behavior yet.

## Leaderboard

- 3D evidence visualization is a view over existing leaderboard rows;
- it does not create new scores/ranks.

Archive stale docs if they materially contradict the new authority.

Do not create redundant docs solely to inflate evidence count.

---

# 20. PACKAGING

After a genuine promoting Bench PASS:

1. set package/app version to `6.7.9`;
2. ensure fresh `dist/` belongs to the exact promoted source tree;
3. exclude:
   - `.git`;
   - `node_modules`;
   - `.locai`;
   - temp workspaces;
   - caches;
4. package:
   - archive: `LocAI-studio_v6_7_9.zip`
   - inner folder: `LocAI-studio_v6.7.9/`
5. use the existing gated release packaging / fingerprint process;
6. verify packaged normalized candidate fingerprint matches promoted candidate fingerprint;
7. report explicit MATCH.

Do not hand back a ZIP called release-ready if promotion failed.

If qualification cannot pass, return:

- latest stable checkpoint;
- exact failing claims;
- next action;
- no fake promotion.

---

# 21. OWNER SMOKE HANDOFF — DO NOT RUN THESE FOR THE OWNER

v6.7.9 has only two release-closing live Hub smokes.

Do not create a giant live provider matrix.

## OWNER SMOKE A — Artifact Runtime II / Three.js

Fresh Standalone Hub job.

Owner goal, equivalent to:

> Build a self-contained interactive Three.js visualization as a finished web artifact. Use an execution environment to implement it. The returned artifact must run entirely inside LocAI Artifact Runtime with no CDN/runtime network dependencies. Include persistent interactive state and at least one meaningful control. Verify it, return it ready to run, and preserve execution/tool/verification/provenance receipts.

Expected product behavior:

- owner does not need to understand npm;
- owner does not manually whitelist package-registry domains;
- Hub plan may infer package installation;
- build task gets bounded dependency egress;
- offline verification task runs with network off;
- Approve & Run works;
- no dead blocker controls;
- recoverable failure self-recovers under existing authority;
- final artifact opens in Artifact Runtime;
- no runtime CDN/network;
- receipts/spend/provenance correct;
- owner review actions reachable.

If this fails, **Self-Build does not run.**

## OWNER SMOKE B — FINAL BOSS SELF-BUILD

Only after Smoke A passes.

Select one meaningful current roadmap payload.

Hub receives:

- LocAI source through the canonical self-build source path;
- a real frozen build plan;
- normal production crew;
- normal owner execution authority.

Hub must:

- plan;
- map claims;
- receive one approval;
- implement;
- recover;
- verify;
- repair if needed;
- promote/package candidate;
- preserve spend/provenance;
- return working build.

Do not use a toy benchmark.

The final boss should advance real LocAI roadmap work.

---

# 22. EXPLICIT OUT-OF-SCOPE

Do not broaden v6.7.9 into:

- full TAI governor implementation;
- Decision Lab;
- slash routing;
- About TAI;
- universal composer;
- voice;
- v6.9 Jarvisification;
- local-engine registry;
- broad provider modernization;
- new Alibaba model families;
- full pricing re-research;
- general Runtime II capability expansion;
- general browser automation;
- new computer-use authority;
- Gallery redesign;
- Projects redesign;
- Roundtable redesign.

The only roadmap item pulled forward is:

> a canonical capability **query interface** exposed elegantly in Squad, over existing truth.

The 3D Leaderboard is a focused current product visualization improvement, not the v6.9 UI rewrite.

---

# 23. STOP CONDITIONS

Stop and report instead of broad-refactoring if:

- typed approval blockers cannot be introduced without replacing the Hub state machine;
- task-scoped network isolation cannot be implemented without weakening owner authority;
- offline verification would require arbitrary network;
- exact pricing for a current selectable Alibaba model cannot be established from frozen/authorized first-party evidence;
- Account visual unification requires deleting provider-specific operational functionality;
- the Leaderboard 3D view would require a second scoring/ranking authority;
- the final full suite fails on an unrelated historical regression that predates v6.7.8;
- promoting Bench contradicts a named production-path claim.

Do not “fix” a stop condition by weakening the acceptance criteria.

---

# 24. DEFINITION OF DONE

v6.7.9 is done when all are true:

> A Standalone Hub plan cannot be blocked by a fake “unmapped claim” gate.

> Every owner-visible approval blocker is correctly typed, correctly labeled, and has a real resolver when one exists.

> Approve & Run has been deterministically clicked through the production mount and reaches real run behavior.

> Button Honesty / Action Reachability cannot pass by presence alone.

> A Three.js-style synthetic plan can use bounded build dependency egress and then verify offline under task-scoped isolation.

> The owner does not need a “Node package registry” niche control to make a normal artifact build work.

> Hub diagnostics export approval blocker truth and one canonical recovery policy.

> Run Setup expansion no longer pushes Build From Plan down the opposite column.

> Crew cards show Provider → Model as identity; passive capabilities no longer masquerade as selectable tools.

> Mission secondary actions have visible fill; Execute/Approve remains the strongest action.

> Spend Details lives beside plan economics.

> All job files live under one Job Files / Outputs authority.

> Connections and provider Account pages use one coherent visual chassis, with Alibaba as the accepted reference.

> Alibaba Inspect Catalog production path records raw catalog evidence into canonical discovery without auto-qualification.

> Qwen Image 2.1 Pro has the frozen Tokyo `$0.035333 / image` price.

> Every normal production-selectable remote Interact/Generate model has exact pricing authority or is removed/blocked until it does.

> Alibaba Generate shows useful estimates/rates rather than merely saying pricing exists.

> Alibaba space subtitles are model-neutral and selected-model Tips explain the actual contract.

> Prompt enhancement / mode / enhanced reasoning are understandable without external explanation.

> Alibaba source wells remain left-anchored across model selection.

> Veo uses the shared split negative-prompt composer + save behavior.

> Owner-entered provider balances and actual spend remain separate from LocAI telemetry and settlement.

> Squad exposes an elegant capability query lens over the existing registry, not a second registry.

> Global Ledger Leaderboard is a meaningful, interactive 3D evidence constellation with accessible fallback and a larger readable evidence table.

> Typecheck passes.

> Final `npm test` passes.

> Production build passes.

> One Full Release Bench passes with `--promote`.

> Final ZIP fingerprint matches promoted candidate.

> Owner Smoke A remains pending for the owner.

> Final-boss Self-Build remains pending until Smoke A passes.

---

# 25. HANDOFF REPORT FORMAT

Return exactly:

1. final archive link;
2. final git/checkpoint commit SHA;
3. starting archive SHA verification;
4. package version;
5. typecheck result;
6. final `npm test` suite/file counts;
7. build result;
8. promoting Bench run ID;
9. ordered build-plan / addendum hashes;
10. promoted normalized candidate file count + fingerprint;
11. packaged normalized candidate file count + fingerprint;
12. explicit fingerprint MATCH;
13. concise list of v6.7.9 claims proven;
14. owner Smoke A checklist still pending;
15. Self-Build final boss still pending behind Smoke A.

Do not call it done because the code compiles.

Do not call it qualified because a helper exists.

Do not call it reachable because a button renders.

**This release earns its name only if the owner-visible production paths agree with the claims that certify them.**
