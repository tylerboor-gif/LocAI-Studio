# LocAI v6.8.2.2 — Spending Posture, Economic Continuity & Roundtable Recovery

**BUILD CONTRACT · OWNER-SCOPE LOCK · 2026-10-09**  
**Target version:** `6.8.2.2` — a new corrective release, **not** another `6.8.2.1` reissue.  
**Starting source:** `LocAI-studio_v6.8.2.1-c3-final.zip` (the shipped Moonshot Search/Fetch corrective).  
**Baseline ZIP SHA-256:** `f92152f3fa9894d8fe490b64bc9455531e01f2b877df45e78426dd2ee8cf5170`  
**Archive root:** `LocAI-studio_v6.8.2.1/` (the new build must update its version and release metadata appropriately).  
**Starting disposition:** `BLOCKED`, not `RELEASE`; preserve the original v6.8.2.1 acceptance record and outstanding owner gates.  
**Owner-paid live calls:** only after deterministic qualification, run by the owner; **none by the builder**.  
**Scope:** four corrective lanes: (A) spending posture and shared broker, (B) independent Roundtable lifecycle, (C) Kimi inference/tool evidence and UI parity, (D) economic regressions and final qualification. No new capability program.

> **Owner's governing correction:** “Spend should still be loud and in the user's face everywhere but ... it should not be a barrier unless the user explicitly chooses for it to be.” A global spending threshold is an aggregate *financial* control, **not an execution-dependency graph**. A budget broker must never become an accidental application-wide permission system.

> **Critical truth constraint:** “Stop the call at $X” is not an exact universal feature of cloud inference. Providers typically bill at completion and may not support mid-request dollar termination. LocAI can stop **new dispatches**, request cancellation, and—where a provider has a documented enforceable request cap—reserve enough headroom before dispatch. LocAI must never promise that a remote provider invoice cannot exceed $X when the provider contract or billing telemetry does not support that guarantee.

---

## 0. Executive outcome and hard boundary

Deliver the behavior the owner originally meant by **one global ceiling rather than five different limits**:

1. **Every paid operation is metered and visible**: model input, output, thinking/reasoning, cache, provider services, hosted execution, and app-executed tools where evidence exists. Distinguish reported actual, calculated/derived, reserved maximum, estimated and unknown. Never print unknown as `$0`.
2. **One visible target per operation** (Roundtable continuation / Hub job / applicable scoped workflow), with an **explicit spending posture**: `Advisory` (warn and continue) or `Hard Stop` (prevent additional unauthorized cost). Additional backend caps and rate-limit protections may exist, but users must not have to juggle five spend knobs to get a conversation.
3. **Advisory is the default for newly created conversational operations**. A threshold in Advisory mode is a warning, **not a broker admission constraint**. The user opts into a financial Hard Stop deliberately. Preserve existing saved or already-approved hard-stop intent through migration; never silently relax or reinterpret persisted authority.
4. **Each seat/task is economically independent, though it contributes to the same aggregate total.** One missing receipt, failed seat or unaffordable model cannot turn all following independently eligible models into errors.
5. **Hard Stop still means something.** Under explicit strict mode, admit only requests whose permitted exposure can fit under the selected ceiling, or refuse that specific request before dispatch. Truly unpredictable post-dispatch charges require honest escalation; do not claim a hard guarantee that cannot be supported. Do not let money policy alter file/network/credentials/tool/execution/role authority.
6. Preserve the **successful Moonshot Search Basic / Search Pro / URL Fetch integration** from c3 and correct the observable remaining Roundtable defects. Do not replace the integration or add a second broker.

**Scope priority:** Fix the *contract boundary* once, not individual provider symptoms one by one. Do not replace the inference broker wholesale, redo Hub, add more authorization toggles, or use a simulated green suite as evidence of live provider success.

### Simple aggregate example (illustrative numbers, not observed charges)

| Completed operation | New known cost | Known cumulative cost | Unspent against a $1 target |
|---|---:|---:|---:|
| Kimi | $0.30 | $0.30 | $0.70 |
| Gemini | $0.20 | $0.50 | $0.50 |
| Grok | $0.10 | $0.60 | $0.40 |

In `Advisory`, display a warning on crossing $1 and continue within the **other separately authorized** capabilities. In **owner-selected Hard Stop**, account for enforceably bounded pending exposure as well as known charges before dispatching another billable request. Neither mode may misrepresent incomplete provider data as final actual spend.

---

## 1. Why we are here — evidence and root-cause inventory

### 1.1 Owner-observed, live failure — 2026-10-09 c3 smoke

Source: screenshots from **LocAI Roadmap → Roundtable Session 3**, running `v6.8.2.1` c3. The owner configured eight participants and a **$1 strict continuation ceiling**. Kimi was first.

- **PASS — Kimi Search Basic actually ran.** UI showed `WEB SEARCH · Web used: Search Basic · $0.002`, provider results, URLs and model prose referencing those results. The search was not merely claimed in text.
- **PARTIAL — Kimi billing.** The visible receipt showed derived model spending of approximately **$0.038** plus the **$0.002** successful Search Basic service line, but still contained an **Unknown** billing dimension. The visible numbers do **not** establish why the residual dimension was unresolved or identify the exact inference hop.
- **FAIL — independent seats.** Completion banner: **1 completed, 7 skipped, 0 failed, 8 configured**. GLM, Claude, DeepSeek, Qwen, Grok, GPT and Gemini each received the same inherited refusal: `earlier unreported billing on this budget is unbounded`. Their requests were not sent.
- **FAIL — presentation parity.** Kimi Web Search appeared in a separate evidence block, whereas memory activity used the chronological in-turn work log. Owner requests Web Search inline with the corresponding seat's other tool activity, with receipts intact.
- **UX evidence:** The failure was repeatedly rendered on every subsequent seat. The fact that the completed Kimi turn was inexpensive is **not** proof the billable maximum was bounded; it *is* proof that the interface did not give an actionable per-request explanation and that a single incomplete receipt wrecked the Roundtable.

**Unproven until trace replay:** Which exact Kimi inference hop was classified unbounded; whether the sent cap was recognized; whether a returned usage frame was omitted/misparsed; whether a pending service receipt polluted an inference receipt; whether reconciliation lost its reservation; or whether the wire truly lacked a documented enforceable maximum. **Investigate these before changing classification logic.**

### 1.2 What inspection of the actual c3 source established

The uploaded c3 archive was inspected (not a new build execution). Actual source locations:

| Source seam | Observed behavior | Implication |
|---|---|---|
| `src/utils/inferenceBroker.ts` | Explicit heading `ONE GATE FOR BILLABLE REQUESTS`; `reserve()` checks every attached budget's unknown exposure and may throw before sending. | Shared infrastructure is intentionally cross-surface, and can block unrelated Roundtable seats. **This does not prove it was literally copied from Hub**. |
| `src/utils/durableBudget.ts` | Tracks per-request `reserved / dispatched / settled / unresolved`, known amounts, bounded or unknown exposure; `blockingUnresolvedCount` counts unknown unauthorized exposure. Atomic persistence exists. | **Reuse this accounting model**. Do not replace it with an in-memory counter or abandon unknown cost provenance. |
| `src/utils/inferenceBroker.ts` `reconcile()` | Only treats incomplete billing as *bounded* if `wireBounded` plus a finite wire cap survives. Otherwise stores an `unknown` exposure. | A missing usage frame can become a table-wide stop if the bounded-wire condition was not met, even where an earlier known subtotal exists. |
| `src/utils/inferenceBroker.ts` `inferenceFetch()` | Derives text admission envelope from the **transmitted** payload; strips unapproved hosted tools, and relies on `reasoningWithinCap(provider)==='documented'` for a safe missing-usage bound. | Prior fixes were real but a live residual remains; trace each continuation independently. |
| `src/utils/modelContract.ts` and `docs/qualification/V6_8_2_1_OUTPUT_CAP_CONTRACTS.md` | Kimi cap/reasoning relation documented in the existing qualification; Gemini, xAI, Z.ai, DeepSeek, Alibaba remain marked **unverified** for whether the output cap encompasses reasoning. | Don't invent universal cap semantics. Verify first-party current docs per transport/model; hard mode may need seat-specific refusal. Advisory mode must not be held hostage to those unverified contracts. |
| `src/components/RoundtableWorkspace.tsx` `runDebate()` | Builds one `BudgetRef` per continuation (currently `$1` default); runs speakers sequentially and **catches per-seat errors**, but all later seats still enter the shared broker. Also has a separate `spentThisRun >= cfg.spendCeiling` early-stop path. | Two overlapping stopping mechanisms exist: UI/runner dollar total and broker durable exposure. Refactor them to consume one canonical posture/snapshot. |
| `src/utils/roundtable.ts` | `DEFAULT_SPEND_CEILING = 1.0`; `seatParamsFor()` resolves provider-specific output configuration. | Having `$1` in the UI currently means **hard** regardless of whether owner chose financial blocking. Distinguish display target from enforcement. |
| `src/components/ConversationEvidence.tsx` and `src/components/ToolDisclosure.tsx` | Provider search evidence is rendered as `ToolDisclosure` after prose; memory/client-tool events use a different activity/work-log presentation path. | Normalize **presentation** and chronology while preserving immutable tool-event evidence; do not stringify big tool outputs into model context. |
| `src/utils/fullSendAuthority.ts` and `src/components/SpendingPosture.tsx` | Hub already has an internal `knownCeilingMode: 'hard' | 'advisory'` distinction, but its current default is hard and advisory is coupled to explicit Full Send uncapping. | **Reuse semantics, not coupling.** Ordinary spending posture should not require Full Send, unknown-provider pricing approval, or additional filesystem/network authority. |
| `src/utils/servicePricing.ts` | Moonshot Search Basic `kimi.search` **$0.002**, Pro `kimi.search_pro` **$0.003**, Fetch `kimi.fetch` **$0.002** are already registered with billable-success conditions. | Keep registry-based prices and provider-wire capabilities; do not reintroduce legacy `$web_search`. |

### 1.3 Prior work and why a fourth v6.8.2.1 reissue is wrong

- v6.8.2 first broke substantive Roundtable participation through excessive/wrongly expressed spend reservations and inadequate provider caps.
- v6.8.2.1 corrected shared estimation, cap fields, known/unknown separation, and a sequence of bounded-retry issues. Tests improved, but owner-paid smoke still found a cascade.
- `c2` repaired Kimi K3 cache-write pricing and the discrepancy between **requested** and **transmitted** hosted tools; `c2-final` preserved the Hub no-double-payment guard and repaired test/label issues.
- `c3-final` implemented and registered **all three Moonshot REST tools**, preserved Kimi reasoning/function continuations, and added permission/receipt/retry coverage. **Live Search Basic passed**, but the Roundtable cascade remained. Search Pro and Fetch remain live-unverified, not missing source features.
- Thus v6.8.2.2 is an **explicit shared-contract correction**, not another Kimi pricing patch. Preserve previous passing evidence but insist on a new complete qualification grid on the new final source.

**Historical owner intent (owner-stated, not proven code-history attribution):** “I just need one global ceiling instead of five.” This was interpreted operationally as a hard broker admission gate on every paid request. The source proves the current cross-surface broker and current hard-dollar default; it does **not** prove which historic conversation introduced the design.

### 1.4 Research and provider-contract homework already completed

- Canonical rate registry exists: `pricingRegistry.ts`, `servicePricing.ts`, per-request traces, derived/actual receipts, and durable economic requests. Avoid parallel accounting systems.
- Moonshot's standalone REST Search Basic / Pro / URL Fetch and pricing are already integrated in c3; the legacy `$web_search` lifecycle is retired in that integration. Docs: `https://platform.kimi.ai/docs/llms.txt`, `https://platform.kimi.ai/docs/pricing/websearch`, API references `/docs/api/tools-search`, `/docs/api/tools-search-pro`, `/docs/api/tools-fetch`.
- Kimi Chat Completions tool lifecycle needs streamed argument assembly, all matching `tool_call_id` results and full assistant message replay including `reasoning_content` for K3 continuation. c3 has production-path tests; owner Search Basic verifies a functioning instance, not every boundary case.
- `docs/qualification/V6_8_2_1_OUTPUT_CAP_CONTRACTS.md` records exactly which reasoning/output-cap semantics are documented or unverified (as of 2026-10-08). **Do not upgrade “unverified” without directly checking official documentation** and model/transport-specific behavior; don't generalize one endpoint to another.
- Atomic multi-wallet budget transactions already exist. Preserve cross-tab correctness, request identity, lease/Stop Job constraints and refund/reconciliation integrity.
- The 2026-10-07 planning handoff describes historical cost concern as a **first-class visibility and optimization goal**, not permission to silently degrade provider competence or suspend workflows.

---

## 2. Frozen policy contract — one target, explicitly selected enforcement

### 2.1 Two modes, not five user-facing cost permissions

Represent user intent with a typed, auditable **Spend Posture** for each operation. Suggested interface (adapt names to existing types, preserve their provenance):

```ts
type SpendPosture = {
  mode: 'advisory' | 'hard';
  targetUsd: number;                // one displayed target; > 0 to alert/enforce
  origin: 'new-default' | 'user-selection' | 'legacy-hard' | 'approved-plan';
  confirmedAt?: number;             // required for a new user-selected hard stop
};
```

- `Advisory`: aggregate spending, flag projections, warn as spend approaches/crosses target, continue admitting economically eligible *otherwise authorized* requests regardless of the target. Advisory is **not** `allowUnknownPricing`, does **not** grant paid tools and does **not** confer execution or credential authority. The underlying charge may be genuinely unknown, but it must remain conspicuous in the ledger.
- `Hard Stop`: admit only when the **worst defensible permitted outstanding exposure** can fit within target; refuse a particular request if not. Other cheaper/fully bounded seats may still run. Stop new billable dispatches at exhaustion; cancel active calls **best effort**, not as an invoice guarantee. When a request's total possible bill is truly unknowable, refuse it **before** dispatch or require an explicit change of spending posture (not a hidden blanket exception).
- **No silent migrations**: existing saved Roundtables with missing `mode` were historically hard. Interpret as `legacy-hard` until the owner explicitly changes it; clearly label the inherited posture. Existing approved Hub jobs and role wallets remain binding under their approved plan. **New** Roundtables default `Advisory` with a visible `$1` suggested alert target, not a secret `$1` hard stop.
- **Hub new-job policy reconciliation**: This owner's new direction supersedes the *unapproved new-draft default* of an automatic hard job ceiling. New Hub Drafts should show a **suggested target (e.g. existing $2)** and an explicit `Hard Stop` opt-in rather than making the suggested amount an implicit veto. Preserve previously approved jobs, explicit role wallets and execution authority without retrospective changes. Document this as a deliberate owner-policy amendment to the earlier guided-Draft default, and regression-test it. If the current persistence/schema makes this unsafe to do surgically, mark it an **open release blocker requiring owner decision**, not a silently deferred requirement.
- `Full Send` remains job-scoped, plan-bound consent for **unknown-cost** dimensions as already approved; ordinary `Advisory` must not require Full Send. Its existing explicit uncapping authority must not accidentally re-enable a separate hidden financial veto; retain any previously approved hard role wallets. Any renaming/clarification should be minimal.
- A user who chooses `Hard Stop` **must not** have that choice bypassed by Full Send, a model tool request, unreported usage, a subsequent seat, or an unrelated view. Changing posture affects future dispatch, not past authorization/history.

**Non-financial gates always remain independent:** file writes, role/producer ceilings explicitly approved in a Hub plan, network/egress, credentials, workspace scope, hosted shell, user confirmations, tool eligibility, provider connectivity, rate limits and cancellation. A spend posture cannot create those permissions.

### 2.2 Canonical economics (the simple mental model)

Maintain the existing per-operation durable ledger and reconcile **per physical charge-bearing request**. At all times show at least:

```text
known_spent = sum(provider actual or defensibly derived charges already incurred)
active_reserved = sum(enforceable holds on dispatched/in-flight requests)
bounded_unresolved = sum(unpaid possible residuals supported by real provider-wire limits)
unknown_unbounded = count + identities of charges whose maximum is not established

hard_headroom = max(0, hard_target - known_spent
                   - active_reserved - bounded_unresolved)
```

Do **not** double count derived subtotals, service calls, late usage, or reservations as actual spend. Do not fold unknown into `$0`, and do not call the `hard_headroom` value the definitive account balance. A provider invoice is final authority for final external billing.

For `Advisory`, the exact same evidence is recorded. The target is a **comparison line for warnings**, not a condition for dispatch. Display known spending and unresolved exposure side by side. Unknown charges may cause the final provider total to exceed the target; say so.

For `Hard Stop`, known amounts plus **finite residual worst-case** must be admitted atomically. All overlapping owner-approved wallets are checked if actually configured; they must be clearly disclosed as separate binding constraints, not masquerade as the one user's Roundtable target. Unbounded unknown exposure cannot be treated as a finite reserve. It is safe to continue unrelated seats **only** where their shared strict financial guarantee demonstrably remains valid.

**One target is per authorized scope, not a fictional single user account-wide bank balance.** Roundtable continuation, Hub approved job, and other workflows maintain their own scope identities, while the global ledger can aggregate their receipts for display. Do not let a Roundtable request from one conversation poison a new session or another surface.

### 2.3 Practical admission behavior

| Circumstance | Advisory | Owner-selected Hard Stop |
|---|---|---|
| Known-price Kimi turn; model and tool receipts complete | Run; report | Run when finite bound fits; settle |
| Usage missing but **wire-proven finite bound** remains | Run next seat; retain uncertainty | Retain finite hold; next fitting seat runs |
| One expensive model cannot fit remaining headroom | Warn only; run if otherwise authorized | Skip that **seat**; consider cheaper eligible seats |
| Provider has genuinely unverified output/reasoning cap | Warn/trace; don't conceal uncertainty | Refuse that *request before dispatch* unless a genuine enforceable bound exists or owner changes posture |
| Known-priced Moonshot Search Basic/Pro/Fetch | Authorized calls allowed; independently metered | Reserve each authorized fee and result-side inference exposure; no free-floating unpriced exception |
| App tool/file/network not authorized | **Refuse tool** | **Refuse tool**; spending mode does not help |
| Exact owner-set threshold crossed | Loud threshold notification; continue | No new billable dispatch; cancellation best effort |
| Unexpected truly unbounded **post-dispatch** exposure in a strict scope | Warning and inspectable evidence | Suspend only the affected strict budget scope if guarantee cannot be maintained; explain request identity and remediation, no seven cloned errors |
| Provider outage/401 or local tool failure | Report relevant cause | Report relevant cause; never disguise it as a budget/refusal |

### 2.4 Avoid hidden financial blockers

- Never add five mandatory financial forms just because underlying adapters support token or service limits.
- Distinguish **execution safety limits** (tool rounds, timeouts, loop brakes) from **spending controls**. They may remain internally bounded, with clear explanations when encountered.
- A budget *warning* must not strip already authorized priced Web Search, alter a model, downgrade reasoning, discard instructions, or force local models without user/Governor choice.
- A Hard Stop must not silently disable unrelated seats once a single seat is refused. An unpriced request should not be sent and then used to block everyone as a normal admission strategy.
- No silent retries, duplicate paid calls, invented cost estimates, negative residuals, stale reservation expiry masquerading as “free”, or reset of a disputed charge to zero.

---

## 3. Lane A — shared broker and spending posture (highest priority)

**Required claim IDs:** `v6822.spend.posture_explicit`, `v6822.spend.accounting_always_on`, `v6822.spend.scope_isolation`, `v6822.spend.hard_admission_truth`, `v6822.spend.bounded_uncertainty`, `v6822.spend.idempotent_recovery`, `v6822.spend.hub_authority_parity`.

### A1. Reproduce before editing

1. Feed the **c3** source a deterministic replay of the live 2026-10-09 Kimi Search Basic → subsequent seats sequence using the real Roundtable orchestration, production broker, Kimi adapter, ledger and UI hooks with controlled provider responses. Record the exact stage and billing claim causing `blockingUnresolvedCount > 0`. Make sure its **baseline fails** for the actual observed condition, rather than for a fabricated provider/tool combination.
2. Produce a request-by-request evidence table: `actionId`, economic request ID, provider/model, stage/hop, the actual **sent** cap field/value, tool payload, wire fingerprint, usage arrival/completeness, model/service subtotal, reservation, residual classification, and affected shared-budget key. Redact keys, bodies, sensitive files and search content.
3. Determine whether the real defect is (a) missing/ignored Kimi usage per continuation, (b) cap not present on subsequent wire, (c) wrong `reasoningWithinCap` application, (d) premature reservation reconciliation, (e) an independently chargeable service added to an inference receipt, or (f) another reproducible defect. **Do not preselect the answer.**
4. Separate **source-verified** findings from vendor-contract uncertainties and simulated-only assertions. Keep the baseline log.

### A2. Introduce one canonical posture decision

- Add a typed, versioned, persisted posture to the existing budget/operation settings; choose one canonical function that answers whether this operation **enforces** or **only displays** its spend target. Reuse `spendingAuthority` semantics where appropriate but **decouple** advisory budgeting from the Full Send unknown-cost grant.
- Split *metering* from *dispatch admission*. All operations create durable economic request records and observable traces even without a hard budget; an absent strict ceiling must not mean an absent receipt. Ensure the app's session/global ledgers still reconcile.
- Keep one atomic admission path for strict mode, and one nonblocking accounting path for advisory mode. **Do not fork competing economic truth stores** or add a surface-specific second pricing engine.
- In strict mode, reserve against the actual transmitted model/tool request and a documented output/reasoning cap; use canonical rates and provider-specific field names. For a request with no defendable finite maximum, decline before sending and continue considering other seats where safe. Don't pad to “maximum possible app context” when bounded current wire evidence is available.
- In advisory mode, record projections and actual receipts, surface unpriced/unknown exposure, but never call the hard-budget veto branch merely because an alert target exists.
- Preserve per-request idempotency and concurrent/tab-safe settlement; no double-paying retry after ambiguous dispatch. Request fingerprints must be scoped to actual attempted transmissions and not confuse valid Kimi/tool continuations with duplicate sends. Prefer a collision-resistant digest over the existing 32-bit fingerprint where the small localized change can be tested; never persist raw sensitive request bodies simply to dedupe.

### A3. New Hub Draft versus approved Hub jobs

- Explicitly audit `fullSendAuthority.ts`, `SpendingPosture.tsx`, `HubSpendStatus.tsx`, the Hub planner/job settings persistence and `providerExecution.ts`. Existing **approved** Hub job budgets, prior Full Send authority, roles, leases, hosted-shell constraints, Stop Job and duplicate-payment guard remain untouched in meaning.
- Newly generated Hub Drafts reflect the new owner choice: a suggested visible **target** is not itself a hard financial stop. If Hard is chosen, bind it to that approved job/plan, showing it as one deliberate posture choice. Do not covertly add hard role wallets to circumvent Advisory; role wallets explicitly approved for a role remain authoritative and visibly disclosed.
- The user must not need to enable “Full Send” just to turn off the *automatic* suggested cost threshold; Full Send's unknown spend/tool/runtime consent remains separate.
- Retain all existing Hub lifecycle and actual execution compatibility work. A safe financial change that breaks Draft → Plan → Approve → Execute → Review is a failed v6.8.2.2.

---

## 4. Lane B — Roundtable seat independence and honest budget UX

**Required claim IDs:** `v6822.roundtable.independent_seats`, `v6822.roundtable.global_total`, `v6822.roundtable.one_budget_control`, `v6822.roundtable.no_error_spam`, `v6822.roundtable.real_continuations`.

### B1. Make Roundtable a consumer of the canonical posture

- `RoundtableWorkspace.tsx` must **not** decide hard stopping independently via `spentThisRun >= cfg.spendCeiling` when the broker owns the durable ledger. Replace duplicated `spentThisRun` gating with a shared snapshot/posture calculation; keep the project total and continuation total distinct and visible.
- Continue evaluating subsequent seats after a seat-specific error, price unknown, budget preflight failure, disconnected account, or missing output. Honor next-seat context rules. Do not add retries of a failed model just to fill seats.
- If explicit hard remaining headroom can fit a cheaper seat but not an expensive one, **skip expensive only**; do not impose a conversation-level death sentence. If the whole strict operation is genuinely exhausted, show one operation-level `Budget exhausted` explanation and one compact summary of unsent seats—do not replicate seven identical scary messages.
- Preserve individual seat result/receipt/failure histories and participation counts: `completed / skipped / failed / configured` must remain truthful. “Not sent” must not be described as a provider failure.
- The same conversation under `Advisory` should not be blocked because the target has been exceeded or a previous seat's usage report was incomplete. It must still respect connection, file/tool permissions and manual Stop.

### B2. Visible user-facing control, not a finance cockpit

Use the existing panel/header style and canonical design system (`LOCAI_DESIGN_SYSTEM.md`, `LOCAI_UI_UX_SKILL.md`). Show a single compact control in a consistent place:

```text
Spend target  $1.00     [Advisory ▾ / Hard Stop ▾]
Known $0.40  ·  Reserved $0.06  ·  Unresolved: 1 request  [?]
```

Copy requirements:

- `Advisory`: “Warn me at $1; continue authorized work. Charges may exceed the target.”
- `Hard Stop`: “Prevent new requests that cannot fit the $1 target under verified provider limits. Active or unknown external charges may still settle later.”
- `Legacy hard`: obvious tag/information where an older saved Roundtable inherited the previous hard policy. Allow change **for subsequent requests** with deliberate user action; no stealth migration.
- Show `known actual` separately from `derived estimate`, active holds, and unknown. Totals must not treat unresolved charge as zero.
- At threshold, use one visible warning/notice, not modal spam. At true owner-selected strict exhaustion, show one stop reason with the budget/request evidence and what is still possible.
- Expose provider/model/service cost drilldown from the existing receipt and Global Ledger, including search/tool charges and the exact failing inference hop. Do not add another spend dashboard.

**Parity:** Chat/Interact, Compare, Roundtable, Projects and Hub must all use consistent authority semantics and spend labels for any paid flow they support. Ship no surface that silently imposes a default hidden hard veto, nor any surface that drops telemetry in Advisory. This is a shared contract and regression check, not permission for unrelated UI redesign.

---

## 5. Lane C — Kimi and tool chronology closure

**Required claim IDs:** `v6822.kimi.unresolved_hop_root_cause`, `v6822.kimi.tool_receipt_parity`, `v6822.kimi.moonshot_preserved`.

### C1. Fix the *exact* live-incomplete Kimi receipt

- The new Moonshot adapters in c3 are **not** to be replaced. Search Basic produced results in a real owner smoke. Search Pro and Fetch remain implemented but live-unverified.
- Find the inference hop that became unresolved **after** Kimi successfully used Search Basic. Confirm the transmitted `max_tokens`/relevant transport cap, reasoning behavior, presence/absence of final streaming usage, provider request IDs, continuation role/ID, and settlement timing.
- Where a provider-documentation-backed hard maximum exists, retain a **bounded residual** and allow later economically admissible seats. Do **not** convert a derived subtotal into proof that the remaining bill is zero or that a remote cap exists.
- Ensure standalone Moonshot service calls are charged as their own requests, not double counted or merged into an invalid model bill. The c3 published rates and billable-success conditions remain canonical; missing provider outcome must keep its truthful uncertainty.
- Verify current Kimi API documentation and supplied source version before altering streaming or cap semantics. Output must be a substantive continued answer, not merely a tool request or preamble.

### C2. Put Web Search in the seat's actual tool activity stream

- Normalize `ChatToolEvent`/client work-log and `ToolDisclosure` into one chronological **seat-scoped** rendering. Search Basic/Pro/Fetch and memory/file/application tools should appear as in-turn activities attached to the seat that invoked them. Each keeps its own identity, status, timestamps/order, arguments (safely redacted), result URLs, measured fee, source/provenance and full downloadable evidence if needed.
- Do not reconstruct or misstate tool chronology merely because streaming Markdown precedes/follows events. Where precise interleaving is unavailable, show an honest ordered activity group rather than claiming inline exact sequence.
- Do not render enormous search JSON inline by default or copy tool traces back into provider context. Existing `ToolDisclosure` preview bounding and separate receipt records are important safeguards.
- Retain full keyboard/accessible navigation and visible spend; avoid double rendering the same search event via both evidence and work-log pipelines.

---

## 6. Lane D — qualification, test plan and evidence integrity

**Required claim IDs:** `v6822.qa.live_replay_baseline`, `v6822.qa.production_path`, `v6822.qa.final_grid`, `v6822.qa.hub_nonregression`, `v6822.qa.owner_smoke_pending`.

### D1. Golden rule: tests must prove the *bug class*, not only today's provider

New regressions must fail on **exact c3** and pass on the final v6.8.2.2 source, using the same production Roundtable orchestrator, inference broker, durable ledger, provider adapter and render/event seams, with controlled transport responses. Do not stub the tested economics logic or manufacture a separate toy scheduler. Store before/after receipts and outcomes.

| Case | Required proof |
|---|---|
| **Original owner failure** | C3: Kimi Search Basic succeeds but an incomplete inference hop poisons seven seats. Corrective: identifies boundedness correctly if justified; later fitting seats proceed. If hard guarantee genuinely cannot be maintained, explain it instead of manufacturing a pass. |
| Advisory default | Newly created Roundtable with `$1` target continues after `$1` is crossed; warning and exact receipts remain. No “Unknown spend” permission required merely to ignore the advisory target. |
| Hard owner choice | A user-selected `$1` Hard Stop cannot dispatch a request that would exceed a verified maximum. Strict behavior persists after reload. |
| `legacy-hard` migration | Saved pre-v6.8.2.2 `$1` Roundtable stays hard until deliberate change; UI never hides this. New defaults differ. |
| Aggregate independent receipts | Kimi, GLM, Claude and service calls sum correctly; no duplicate model/service billing; derived versus provider actual preserved. |
| Bounded missing usage | Incomplete request holds defensible residual and later seats continue if headroom permits. |
| Truly unbounded proposed seat | Strict request refused **before send**; other eligible seats may proceed; advisory records risk and sends only with ordinary tool/credential authorization. |
| Unexpected unbounded after send | Remains unresolved, never zero; strict scope safely suspended if needed and displayed once. Other sessions are not contaminated. |
| Expensive seat then cheap seat | Strict budget skips only the expensive seat; the cheap seat still runs. |
| Exhausted strict budget | No new paid dispatch; one readable status and accurate unsent count. |
| Recovered/late/duplicate receipt | Idempotent reconciliation, no negative or phantom headroom, actual overrides derived; concurrent tabs do not exceed authorized headroom. |
| Identical resend vs. real continuation | Same ambiguous billable request never silently re-executes; a different Kimi tool-result continuation is legitimate. |
| Kimi Search Basic/Pro/Fetch | Canonical capability and service price selection, separate receipts, denied tool remains denied, no regression of live-passing Basic. |
| Mixed memory and web activity | One seat-scoped chronological renderer with accurate fee/source information, no duplication or raw huge evidence. |
| Hub Draft/Full Send/role-wallet parity | New default target posture matches owner direction; prior approved hard jobs remain hard; no authority escalation or double-payment regression. |
| Other surfaces and providers | Accounts, Chat, Compare, Projects, Hub and selected non-Kimi provider wires continue to receipt and apply posture consistently; provider-specific output-cap uncertainty isn't guessed away. |

Use deliberately distinct fixture identities (provider request ID, model, stage, tool call, provider timestamp) to distinguish economic hops. Exercise concurrent active holds, terminal cancellation, provider error with and without usage, cross-tab/reload recovery, and the same-budget/different-budget boundary. Test output cap fields using actual serialized provider request payloads, not mocks that assume a cap exists.

### D2. Provider documentation checks — targeted, not another month-long research project

1. For **Kimi**: current `max_tokens` vs `reasoning_content`, response `usage` availability when streaming and using tool calls, what per-hop usage frames mean, standalone REST tool billable outcomes. Attach exact source URLs/dated extracts in qualification and the actual observed adapter wire fields.
2. For **Gemini, xAI, Z.ai, DeepSeek, Alibaba**: close the specific known gap—does this model/transport's output limit also bound reasoning tokens, and what provider-wire field enforces it? State **documented / qualified empirically / unknown** separately. Do not upgrade contract claims from inference or a generic OpenAI-compatible schema.
3. Under advisory, unknown cap semantics are a receipt warning, **not a financial hard-stop trigger**. Under explicit strict mode, an unverified cap stays a pre-dispatch refusal for that request unless another proven bound exists. Never silently run an unbounded strict call.
4. Do not substitute a “max tokens set in UI” for actual provider cap enforcement, and do not count cached tokens as guaranteed free. Only supported service pricing/usage counts.

### D3. Verification commands and preservation rules

- Run fresh `npm run typecheck`, `npm run build`, and **all 16 permanent suites** against the final source. Use the existing suite runner; do not relabel c2's green grid as a v6.8.2.2 rerun. Record exact commit, commands, exit status and complete logs.
- Before that, run focused broker, durable-budget, model-contract, provider-wire, Roundtable, tool-evidence, receipt, Hub execution and owner-UI tests. Run source ZIP integrity, no `node_modules`/venv/secrets, no ignored unrelated deletions, no forbidden binary symlinks.
- Preserve the prior **34 v6.8.2.1 claim IDs** and their real status; add the v6.8.2.2 claim IDs above. Do not relabel previously pending owner visual or live provider smokes as passed.
- Maintain BUILD_STATE, release notes, current architecture/contracts/codemap where changed, qualification delta and source fingerprint; provide new source ZIP, git history bundle and a short reproducibility manifest. Bump **only** to `6.8.2.2`.
- No unrelated refactors of provider adapters, Hub workflow, Gallery, Decision Lab, Local Governor or Test Lab. No paid testing by the builder, no artificial file-count proof for Hosted Shell compatibility.

### D4. Builder deliverable evidence

Provide **one concise audit report**, containing (a) exact c3 baseline failing assertion and logs; (b) root-cause table with each finding tagged verified/inferred/vendor-unknown; (c) changed-file and policy-delta inventory; (d) canonical “$1 Advisory / $1 Hard” behavior traces showing known/held/unresolved; (e) complete suite/build grid; (f) residual risks and exact paid owner-smoke plan; (g) release disposition: `BLOCKED`, `CONDITIONAL` or `RELEASE` only when each applicable original gate genuinely passes.

**Do not sell “seven safer error messages” as Roundtable recovery.** Real completed content from subsequent seats is the main acceptance criterion.

---

## 7. Owner smokes — staged, low-spend, stop-on-failure

**Do not request these until baseline-failing regression + final fresh grid are green.** Owner retains API keys. No additional owner-paid repetitions merely to discover that the same preflight still blocks.

**Smoke A — Minimal Roundtable continuity, owner-selected Hard Stop.** New short Roundtable; `$1.00`, explicitly `Hard Stop`; Kimi K3 with only Search Basic permitted → GLM → Claude (or two known-price, documented-cap alternatives if the first-party cap contract is still unavailable). Prompt Kimi to perform **one verifiable search**, others to give short substantive follow-up. Capture: request-level Kimi model/tool receipts, provider IDs, model actual/derived/unknown, shared headroom before/after, the Kimi search evidence **inline in its work log**, and actual completed later seats. A response that only *claims* a search is not proof. If one strict seat is preflight-ineligible, it must be **skipped alone** with proof no request was sent; choose an admissible subsequent seat. Do not disable strict protections to manufacture a strict PASS.

**Smoke B — Advisory threshold behavior.** New continuation, `$0.01` **Advisory alert target** (choose appropriately so it will be crossed with a naturally small authorized request). Demonstrate clear warning and a subsequent otherwise-authorized model answer, with continuous receipts and no inherited budget refusal. Do not use costly context or long max output. This proves that the target is not a secret hard stop. If all meaningful spend is below target, vary it only with owner consent.

**Smoke C — Kimi tool-family compatibility (existing c3 carry-forward).** Search Pro ($0.003 on a qualifying successful call) and URL Fetch ($0.002 on a qualifying successful call), minimal one-seat prompts, only if not yet accepted from owner evidence. Verify actual tool execution, provider-sourced results and separate receipts; do not conflate with Roundtable economics qualification.

**Smoke D — Existing Hub acceptance, separately tracked.** The original v6.8.2.1 owner-smoke contract remains: Draft and Full Send authority; bounded policy and task/role ceilings; popover and iframe visual checks; recovery, Review, safe no-duplicate execution; and **real large-build provider compatibility** or the explicitly approved alternative with provenance. This is **not** a demand for another paid Hub test merely because broker code changed; use existing qualified evidence and only the unproven gates. Stop on failure and preserve receipts. Hub semantic regressions must pass before owner attempts further expensive work.

**Release criterion:** Passing A + B with correct immutable receipts and no regression, plus appropriate C/D acceptance evidence, is strong evidence for the v6.8.2.2 corrective. Existing original-release acceptance gaps remain BLOCKED until satisfied. Don't conflate “Moonshot Search Basic works” with “Roundtable is restored” or “Hub large builds are qualified.”

---

## 8. Hard non-goals and next version

| Explicitly excluded | Why |
|---|---|
| Laya-MLX local governor launch and Luna comparison | **Locked for v6.8.3**, separate Governor/Decision Lab workstream |
| Apple native Swift STT/TTS and Grok realtime/barge-in | **v6.8.3** voice experiment |
| Universal Composer → TAI Companion Tools-pill merge | **v6.8.3** |
| Radial Send To Gallery promotion | **Deferred**; v6.8.3 refines it **in Test Lab only** (direct drop invocation, true source-slot level three, no route doubling, less icon/text clutter) |
| New provider/tool catalogs | Existing Kimi three-tool set is already implemented; finish existing acceptance |
| Broad Hub rewrite and general economic system replacement | Preserve working execution, provenance, leases, role and tool authority; change only the budget/posture seam |
| Artificial “exact $1 mid-call kill” guarantee | Remote billing semantics cannot support it universally |
| New mandatory per-model token and tool-spend sliders | Owner wants **one target + one explicit mode**, with optional advanced controls only where truly needed |
| Rebrand LocAI → TAI | Proposed v6.9 milestone after real TAI Live Session/barge-in acceptance |

This release exists to **stop financial instrumentation from obstructing LocAI's purpose** while retaining meaningful, truthful user-selected protections. After it qualifies, proceed with the *already locked* four v6.8.3 workstreams; do not expand 6.8.2.2 as a substitute for building TAI.

---

## 9. Final non-negotiable acceptance checklist

- [ ] c3 live cascade reproduced in the real orchestrator **before** fixing it, with the exact unresolved hop identified; baseline logs saved.
- [ ] Spend posture is explicit, versioned and independent of Full Send / Unknown tool authority. New conversational operations are Advisory by default; existing approved Hard intent is preserved.
- [ ] New Hub Draft suggested budget is a visible target, not an unrequested money veto; old approved jobs and role/authority contracts remain unchanged.
- [ ] Metering, canonical pricing, Global Ledger and immutable receipts work **even in Advisory**.
- [ ] One bad or unknown-price seat cannot poison unrelated work in Advisory; bounded uncertainty doesn't poison independently eligible seats in Hard.
- [ ] Owner-selected Hard Stop conservatively blocks only what cannot fit or cannot be bounded; it does not claim impossibly precise remote-dollar cancellation.
- [ ] Roundtable has no independent contradicting `spentThisRun` budget policy and no cascade of cloned budget-error messages.
- [ ] Kimi's actual unresolved inference hop is corrected without guessing service price/cap semantics. All three REST Moonshot tools remain working and canonically priced.
- [ ] Web search and memory/application tools render in one coherent, correctly ordered seat activity flow, with separate fees and intact evidence.
- [ ] All 16 permanent suites + production build + new baseline-failing/corrected-passing economics regressions run clean on **one final-source revision**.
- [ ] Hub Full Send, approved role-wallet ceilings, Hosted Shell provenance, lifecycle, recovery, review, no-double-payment and other non-financial gates remain intact.
- [ ] Original 34 claims, visual/real-provider/large-build owner gates and qualification disposition remain honest; no fake RELEASE.
- [ ] New version `6.8.2.2`, reproducible source ZIP and bundle, updated release notes/contract/evidence, explicit owner smoke and residual-risk handoff.

**Owner's product test:** “Could I have a useful, five-model conversation with one obvious dollar target, see every cent and unknown charge, and let it proceed unless *I* explicitly asked it to hard-stop?”

If the answer is no, **v6.8.2.2 is not finished**, regardless of green unit tests.
