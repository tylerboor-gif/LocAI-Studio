# LocAI Studio v6.8.3.2 — Source-Annotated Build Plan
## Qualification efficiency · universal cache/batch economics · provider tool-evidence parity · TAI stage polish

**Plan date:** 2026-10-11  
**Owner direction:** approved scope in the planning conversation; this document is the implementation contract.  
**Baseline:** owner-uploaded `LocAI-studio_v6_8_3_1-final.zip`; SHA-256 **`82047164f7510b46c4a8b1185b83390e2c50d1c1894b869b0a0f0324e6d91447`**; root `LocAI-studio_v6.8.3.1/`; package version `6.8.3.1`.  
**Baseline disposition:** **CANDIDATE / BLOCKED**. The previous graded source reported **975 PASS / 1 FAIL** (nondeterministic `HX-502`) with owner-live checks pending; it was not a release. Do not relabel it or erase its qualification history.  
**Research dependency:** `LocAI_POST_v6.8.3.1_UNIVERSAL_CACHE_BATCH_COST_OPTIMIZATION_RESEARCH_2026-10-10.md` (the expanded, original consolidated research file; preserve its provider matrix and citations).  
**Design references:** `LOCAI_UI_UX_SKILL.md`, `LOCAI_DESIGN_SYSTEM.md`, current v6.8.3.1 Test Lab screenshots and source; **current approved source/screenshots outrank historical design concepts**.  
**Implementation posture:** one continuous builder workstream; **do not request extra owner check-ins or restart conversations for routine gates**. Protect commits and inline checkpoint bundles at the prescribed milestones. No paid provider calls without explicit separate owner approval.

> **Owner's strongest instruction — read this first:** “Hub needs to be able to operate regardless of cost savings optimization.” This is an execution-safety requirement, not a UX preference. If an optimizer is disabled, fails, has incomplete prices, finds no cache hit, cannot create Batch, or cannot prove savings, Hub and Roundtable must keep their existing standard execution and current financial admission semantics. **Fail open for optimization; do not fail open for financial authority.** No speculative savings may become a budget admission bound.

---

## 1. Contract, exclusions and success definition

### 1.1 Four deliverables, one version

| ID | Deliverable | Acceptance definition |
|---|---|---|
| **TQE** | Cheaper trustworthy deterministic tests | Dependency-aware impact selection, correctly fingerprinted passing-result reuse in development, duplicated-compilation/setup reduction, bounded output and incremental receipts. All 17 existing permanent suites remain canonical; final frozen candidate gets one full grid. Builder is not a progress-bar babysitter. |
| **ECO** | Universal *coverage* for economic opportunities, actual use of **verified** eligible modes | Every current billable/nonbillable dispatch path is inventoried and evaluated for applicable local/free/cache/Batch/Flex/alternate-tier strategies; exact-mode request wiring for approved supported targets; one canonical estimator→admission→request→settlement→trace→ledger chain. Unknown/unsupported/unimplemented paths are truthful and do not block standard execution. |
| **EVD** | Production-shaped tool evidence across providers and conversational hosts | Hosted search/fetch/function activity is attached to the correct assistant turn and persists through stream/replay/reload. Provider adapters emit truthful events from observed execution—not synthesized “search happened” from an enabled switch. Gemini v6.8.3.1 visual fixes and Kimi chronology remain intact. |
| **TAI** | Four surgical stage refinements | Stage/center framing without desktop body scroll, bounded top-right render stats, tool-help relocated to left pane, single refined destinations dropdown and composer visual polish. Do not remount the WebGL canvas, alter voice authority, redesign the orb, or deploy TAI globally. |

**All economic lanes include** text/LLM, code/agentic, context/tool loops, Hub planner/roles/verifiers/retries, Roundtable seats, Interact, Projects, Decision Lab, local/Ollama baselines, TAI sessions, embeddings, Generate (image/edit/video), audio/STT/TTS and other provider transports. **Universal coverage** means that all paths get an explicit, inspectable determination. It does **not** mean every provider offers a discount, or that we may truthfully mark every paid endpoint provider-live qualified without credentials. The eventual implementation/qualification state for each path must be explicit, with no silent deferrals.

**Frozen/out of scope:** Compare feature modernization (including `GEM-01c`), Proving Grounds UI, global TAI companion, new autonomous authority, inbox integration, changes to accepted Radial Send-To donut geometry, speculative Hub scroll D-01 changes, provider-credit guesses, refactoring the economics architecture from scratch, and any unrelated redesign. Shared service code may continue to support Compare without a Compare-specific retrofit.

### 1.2 Execution safety is a release blocker

1. **Preserve the v6.8.3.1 standard path byte-for-byte wherever possible.** New optimization decisions are *advisory by default*: an exact eligible strategy can opt into a narrower provider-specific wire/lifecycle. If not, call the existing path; do not create another sender or broker.
2. **Hard Stop, Advisory, Full Send, and hosted-tool permission remain governed by their current authorities.** A discount is not consent to increase tokens, change provider, change region, retain/upload data, enable tools, queue work, or exceed a ceiling. Preserve `BudgetRef.mode`, `allowUnknownPricing`, `allowUnresolvedHostedTools` and `executionAllowance` semantics. No new UI shadow budget check.
3. **Unknown discount eligibility never blocks a known permitted standard price.** Unknown *base* pricing remains subject to the *existing* owner policy; do not erase that restriction. Missing savings estimates do not invent `$0`, a price ceiling, or a “cannot continue” error.
4. **Reservations use the current defensible actual-wire upper bound** (plus unresolved hosted-tool semantics), not discounted forecast savings. For hard caps, an unconfirmed discount does not justify a smaller reservation or additional budget headroom. Any explicitly discount-dependent hard-cap execution requires both independently proven mode enforcement and appropriate owner authorization; otherwise preserve baseline admission/failure behavior.
5. **Fallback before paid dispatch is safe; after ambiguous provider acknowledgment it may double-charge.** If a discounted mode fails *before* any possible submission, safely use the permitted standard lane under its original reservation rules. Once Batch creation or a billable call may have reached the provider, persist `unresolved/unknown`, reconcile by provider IDs, and do **not** silently resubmit standard or alternate-provider work. Partial completion stays partially billable.
6. **Hub must remain usable with optimization globally disabled**, every eligibility field `UNKNOWN`, stale pricing snapshots, absent cache usage, failed quote calculation, partial Batch status, or unavailable provider-feature endpoints. Roundtable must continue other seats if one provider fails, respecting current stop rules and receipt aggregation.
7. **Savings never trump evidence/quality/privacy/latency.** Avoid local-model or free-search retries solely to claim “free-first”; reuse qualified paths only. Interactive chat and realtime TAI voice are never silently moved to asynchronous Batch.

**Mandatory comparator proof:** Run the same deterministic Hub planner→worker→review→artifact fixture and Roundtable Hard Stop/Advisory→tool continuation fixture with optimization OFF and with ON-but-unsupported/unknown/failing. They must agree on actual dispatch, success/failure, owner controls, budgets, **action/request identity and lineage semantics** (normalize random IDs between independent runs), verifier status, recoveries, warnings and charge confidence. The only acceptable differences are explicitly measured optimizer diagnostics/eligible cost changes. This is more important than a new pricing pill.

### 1.3 Definitions and evidence vocabulary

- `SUPPORTED` = exact model/endpoint/mode documented and correctly expressed by a tested adapter; not the same as provider-live `OBSERVED`.
- `RATE_ONLY` = pricing contract has a rate, but no working production discounted request lane.
- `UNVERIFIED` = document/account/region/endpoint compatibility or actual behavior unknown; make no discount claim.
- `UNSUPPORTED` = negative from applicable first-party provider contract.
- `IMPLEMENTED_DETERMINISTIC` = request shape/lifecycle passes offline, provider-live still pending.
- `OBSERVED_PROVIDER_LIVE` = a real owner-authorized provider response and trustworthy usage/reconciliation exist.
- `ACTUAL_CHARGE` = provider-reported invoice/cost/credit debit when available; `DERIVED_CHARGE` = canonical rate × returned units; `ESTIMATED` = preflight forecast; `UNKNOWN` ≠ zero; `LOCAL_ZERO_API` ≠ free machine resources.
- `PROJECTED_BENEFIT` ≠ `DERIVED_COMPARATIVE_BENEFIT` ≠ `PROVIDER_CONFIRMED_DISCOUNT`. Cache write/storage can make derived comparative benefit *negative*.

---

## 2. Source audit: proven seams to extend, not replace

The following were directly inspected in **the delivered v6.8.3.1 ZIP**. Path and symbol references are implementation anchors, not speculative targets.

| Existing file / location | Source-confirmed current reality | v6.8.3.2 change / protection |
|---|---|---|
| `scripts/run-suites.mjs` | Reads `PERMANENT_SUITES` and release manifests from `src/utils/bench/suites.ts`; loops suite files sequentially, calls `runBundledTest` one file at a time. | Keep CLI and manifest authority; add safe impact and result-cache modes to *this runner* or a minimal companion module. Preserve `npm test` full-release behavior. |
| `scripts/run-bundled-test.mjs` | Each file builds a disposable esbuild bundle and starts a fresh synchronous Node subprocess; handles specific `.tsx` externals, CSS/fonts, `?url` and `app-root.tsx` special handling; v6.8.3.1 reports signal kills. | Benchmark compilation/process startup; share immutable compilation artifacts keyed by transitive dependency fingerprint, not just filename; keep test process isolation unless proven unnecessary; hard timeouts with signal/cleanup receipts. |
| `src/utils/bench/suites.ts` | 17 named permanent suites, release manifests, UI/CLI common authority. Existing final source has ~203 executable test files. | Preserve all IDs and test assertions. Add `6.8.3.2` release manifest and new regressions in *existing* suite folders; no 18th suite or version-named test directories without concrete necessity. |
| `src/utils/inferenceBroker.ts:10–18,20–38,99–138,348–378` | **One billable request gate**; durable multi-budget admission/reservation, execution allowance, fingerprint idempotency, trace settlement. Advisory is metered; Hard Stop is not simply a cosmetic target. `estimateTextRequestUsd` is conservative, independent of cache hits. | **Never bypass** for an “optimized” text request. Attach optional processing-mode metadata without affecting default admission. Keep standard bounds unless provider lane independently proves its bounded tariff; do not price unknown tools as free. |
| `src/utils/durableBudget.ts`, `src/utils/billingEnvelope.ts`, `src/utils/executionReservation.ts`, `src/utils/servicePricing.ts` | Actual authority, known+unresolved service-price composition, hard-bound logic and durable budget records. | Any cache/Batch quote or receipt must use/extend these as appropriate. No `optimizationBudget.ts`, surface-local cost ceiling, or settlement shadow store. |
| `src/utils/hub.ts:1476,3174–3270,4064,4666–4745` | Hub records broker-derived child economic requests and projects ledger rows with task/role/attempt IDs; cost-aware failover and job/role wallet snapshots already exist. | Preserve planning/worker/verifier/repair/Hosted Shell lifecycle and job limits. Optimization failures must not poison job scheduling, pause attention, or change verifier truth. Batch children must preserve role/task/attempt/parent lineage. |
| `src/components/RoundtableWorkspace.tsx:556–566,611–647,744–762` | Existing posture budget (`hard`/`advisory`), unknown-base vs unresolved-tool permissions, canonical rates and broker-derived bound, tool-loop continuation; another seat can continue after a provider failure. | Do not add `discountedEstimate > target` or cache-miss blockers in UI. No speculative future discount subtracting from projected upper bound. Preserve v6.8.3.1 compact name-editor and financial-state behavior. |
| `src/utils/exactPricing.ts:32–95,109–112,148–180` and `src/utils/pricingRegistry.ts`, `src/data/exactModelContracts.ts`, `src/data/alibabaContracts.ts`, `src/data/geminiPricing.ts` | `PricingMode` already recognizes `fast/batch/flex`; model-specific combinations and cache read/write tiers exist. **A rate row does not imply a working discounted API lane**. | Add exact-mode *eligibility+wire implementation status* separate from rate; reject malformed/partially priced mode quotes instead of relying on non-null assertions in batch-rate math. Preserve dated/region-specific original rates. |
| `src/utils/frontierBilling.ts:4–34` | `processingMode()` maps provider service tier to canonical rates. `cacheUsageDetails()` calculates fresh tokens, hit % and a **derived counterfactual** `cacheSavedUsd`, including possible negative write effect. | Enrich to account for true mode, TTL, storage, media units and valid comparison assumptions. Do not count a batch discount again as cache savings or silently assume cache write is free. |
| `src/utils/requestTrace.ts:26–60`, `src/utils/ledger.ts:58–75,122–173`, `src/utils/telemetry.ts` | `UsageReceipt`/`LedgerRow` already have cache token fields and `cacheSavedUsd`; append-only `economicRequestId` correlation; ledger emits telemetry for $0 API and unknown executions even when filtering monetary rows. | Evolve the existing receipt schema **additively** and preserve old history; use original economic identity for every projection. No separate Savings Ledger or token registry. |
| `src/utils/billingReceipt.ts:4–16` | `billingReceiptFields()` projects tokens, service tier and billing but **drops `cacheSavedUsd` and `cacheHitPercent`** from durable ledger projection; `combineBillingReceipts()` aggregates multi-hop costs. | Fix end-to-end and test aggregate identity, partial unknown, negative savings, cache-write premium and child receipts without double-count. Historical rows with no savings remain unknown—not retrofilled guesses. |
| `src/components/RequestTracePanel.tsx:35–92`; `src/components/HubGlobalLedger.tsx:69–146`; `src/components/HubLedgerEvidence.tsx:35–47,142+` | Request Trace already displays cached-token hits and derived cache savings; Global Ledger has Spend/Lessons/Leaderboard/Published Pricing and existing pricing source/freshness UX. | Extend **these** readouts; compact savings strip + expandable breakdown; exact-model/endpoint eligibility in existing pricing details; trace waterfall and pending state. Do not invent a fifth major dashboard. |
| `src/utils/promptCache.ts`, `src/utils/api.ts:1566,2304`, `tests/provider-wire/cache-production-paths.ts` | Some eligible GPT request paths already supply stable-prefix cache hints. | Preserve existing GPT behavior and tested Hub/Projects/Roundtable routing. Add exact-model wire gating and scope-safe identities; don't send hints to unsupported generations. |
| `src/utils/anthropic.ts:587–623,793–1050` | Anthropic request builder handles tools and reads `cache_read_input_tokens` / `cache_creation_input_tokens`; normal request builder does not create explicit cache controls. Hosted tool fees are independently priced. | Implement eligible prompt caching in canonical Anthropic sender with stable prefix order/TTL and actual cache write/read usage; don't confuse cache pricing and provider execution. |
| `src/utils/geminiTransport.ts:77–80,145–179`, `src/utils/geminiInteractionsEngine.ts` | Gemini **Interactions** and `generateContent` are intentionally separate; explicit cache and Batch are excluded from the Interactions lane. Cached usage is parsed. | Keep modern Interactions for eligible live chat. Implement explicit cache/Batch only in supported separate lane with request/receipt parity; avoid wholesale migration or unsupported properties in Interactions. |
| `src/utils/api.ts:1793–1799,1853,2063–2069,2109–2133` | GPT/xAI hosted-tool execution can be counted and charged even when visible search tool evidence is emitted only if citations exist. | Emit durable execution evidence on a *provider-observed* search-call event even without returned links; keep tool type (Web/X), partial/failure/unknown and cost status honest. |
| `src/utils/api.ts:2310–2320,2577–2738`, `src/utils/alibaba.ts`, `src/utils/zai.ts`, `src/utils/deepseek.ts`, `src/utils/kimi.ts`, `src/utils/anthropic.ts` | Qwen/GLM narrowly offer native search in eligible wires, yet comparable structured search-result events are not reliably normalized; Kimi already emits typed standalone tool events; DeepSeek does **not** promise hosted native search on its current transport. | Provider response → normalized existing `ChatToolEvent` **only when executed/returned**; preserve no-native-search honesty and Kimi/Gemini already-fixed paths. |
| `src/pages/Chat.tsx:1062+,1504+,2001+,2037+`, `src/components/RoundtableWorkspace.tsx`, `src/components/ConversationEvidence.tsx` | A shared tool-evidence renderer exists. v6.8.3.1 fixed Gemini reply placement for Interact/Roundtable; Projects already behaved; Compare excluded by owner. | End-to-end provider-shaped tests, not synthetic prebuilt `toolEvents` alone. Same event displayed inside correct assistant bubble on Interact/Projects/Roundtable through streaming, saved replay, mixed seats. |
| `src/pages/{TextToImage,ImageToImage,GptImage,GptVideo,GeminiImage,GeminiVideo,VideoComposer,VideoContinue}.tsx`, `src/utils/{api,xaiImagine,alibaba,generativeCapabilities,providerExecution}.ts` | Image/video transports use native cost units and may be async already, but **provider's discounted Batch API is different from a job that polls or creates multiple outputs**. | Include every creative path in eligibility matrix/receipts. Keep existing synchronous image/video artifact behavior intact; implement only precisely eligible separate Batch wire with consent and lifecycle handling. |
| `src/pages/TestLab.tsx:144–145,299–324`; `src/components/tai/TaiCompanion.tsx:345–352,410–435,496–539`; `src/components/tai/TaiConversation.tsx:169–176`; `src/components/LabComposer.tsx:1–85`; `src/styles/57-v6831.css:8–96`; `src/components/TestLabShell.tsx:30–55` | Unboxed home-screen prototype exists, with one stable canvas host, rail-specific scroll, stage-frame HUD **inside** 3D frame, tools **in right** rail, six destination chips and sticky composer. Desktop stage height `clamp(380px,58vh,720px)` plus greeting, composer, rails exceeds viewport in owner's screenshots. | Four surgical changes specified in Gate D below. Keep canonical header, stable canvas/controller, accepted radial, real state-driven visuals and consent boundary. |

**Audit limitations:** source inspection and official documentation, not current live provider billing, Mac microphone, or owner acceptance. Do not call provider/model/feature live-qualified based on fixtures. This plan does not claim the previous 17-suite full grid was rerun here.

---

## 3. Canonical cross-surface coverage contract (the entire financial pipeline)

**Audit unit:** `provider + exact model ID + endpoint + API family/version + modality + input shape + region/account scope + processing tier + effective date + surface/workflow`. A provider-wide “batch supported” Boolean is invalid. Never use a marketing model family in place of the actual request ID.

For **each real dispatch**, the builder must populate and test a machine-readable row (reuse a current registry/manifest; a narrow typed projection is permissible but not a competing registry):

| Stage | Required evidence / output | Failure policy |
|---|---|---|
| **Discovery** | Exact model/endpoints, capabilities, local/free/quota scope if *observed*, cache type (implicit, hint, explicit/TTL, none), Batch/Flex eligibility, delivery time, tool restrictions, region/retention, documented incompatibility, source URL + retrieval/effective date. | Unknown remains unknown; standard flow not blocked. |
| **Tokenizer / estimator** | Correct model/tokenizer or conservative normalized estimate, reused-prefix potential, cached-read/write/storage cost, text vs reasoning vs audio tokens, image count/resolution, video seconds, tool/runtime fees, account-specific unknowns. Standard+candidate mode quotes and defensible intervals. | Missing optimized estimate ≠ zero and must not change prior standard budget logic. |
| **Plan / approval / budget** | Standard wire-bound ceiling; optional exact-mode quote with latency/privacy/failover/egress; consent scope; action/role/attempt/parent IDs and spend posture. | No silently queued work, provider change, tool enablement, stored private cache or wallet expansion. |
| **Wire dispatch** | Requested and actually transmitted mode, cache hint/breakpoints or native cache ref, async job IDs/custom IDs, provider key/region/model, exact endpoint; standalone/worker/tool continuation. | If optimized wire cannot be built safely, use unchanged standard request before dispatch. |
| **Provider usage** | Reported/derived/unknown token dimensions, read/write/cache TTL/storage, native media quantities, requested/confirmed service tier, search/tool calls, partial billable lines and lifecycle state. | No inferred cache hits, no invented batch discount, no hidden tool fee. |
| **Settlement** | Provider-reported charges if exposed, canonical derived cost otherwise, known tool/runtime subtotal, unresolved cost, current rate/effective date, normal-lane comparable cost, **projected** vs **derived comparative** vs **provider-confirmed** benefit, negative premiums. | Preserve hard/advisory reservations and partial unknown; no duplicate charge on retry/reload. |
| **Durable projection** | One normalized `UsageReceipt` / economic request ID carried into Request Trace, Ledger, telemetry, Hub role/task attempt, jobs, Roundtable seat totals, Decision Lab run and asset lineage, plus TAI session readouts where applicable. | Missing savings projection is an accounting bug, not “zero saved”. |
| **User/Governor readout** | Actual vs derived/estimated/unknown, mode and eligibility source, cached tokens, cache write/storage, batch state, cost/success, tool charges, source provenance, and canonical cost bounds available to the Governor *as advisory data only*. | Governor does not become the spend authority; no automatic model promotion or new production autonomy. |

### 3.1 Native-unit and aggregation integrity

- Cache ratios are `observed_cached_input / observed_provider_input`, not generic “% request saved”; if provider doesn't report it, show `not reported`.
- Source charge (`USD`, local `CNY` + FX source if needed, provider ticks, images, seconds, audio minutes, storage-token-hours, search count) must be preserved before any normalized USD estimate. Do not coerce image generation or audio into invented tokens.
- A Batch wrapper is **not** an additional billable child if its constituent usage receipts are already recorded; append child receipts once keyed on economic identity; wrapper may have separately billable storage/upload charges if documented.
- Provider fees, failed/partial tasks, cache creation premiums, session reconnects, tool continuations and verification/repair attempts must enter both numerator and denominator of real cost-to-complete. Unknown components prevent an exact aggregate, not all visible known subtotals.
- When calculating `standard_equivalent_usd`, use the *same* model, exact input/output usage, endpoint and rate effective date under a documented comparable standard mode. If a batch lane has different service quality, note comparability limitations. Avoid double counting Batch+cache discounts when constructing the counterfactual.
- Provider credits or “free allowance left” must be **observed from an actual supported account API**, not assumed from advertised free-tier eligibility. Search tool free quotas may have separate provider-native units. Local Ollama operations show `$0 provider API`, measured time/compute separately when available.
- The Governor sees quote **confidence**, expiry and missing dimensions. It cannot treat optimizer diagnostics as new execution approval.

### 3.2 Every active surface and invisible economic route must be audited

| Host | Required coverage |
|---|---|
| **Interact** | Initial streamed response, server search/fetch, client function calls, follow-up tool continuation, retries/fallback, compaction, attachments, code tools and quote/trace. |
| **Projects** | Same + authorized project/file context and stable prefix invalidation on revision, permission changes and model switches; no cross-project sensitive cache reuse. |
| **Roundtable** | Each seat, moderator, deliberation/rounds, editorial, retry/recovery, per-seat tool budget and consolidated quote; preserve continuation and separate seat receipts. |
| **Hub** | Planning, draft/approval, specialist assignment, workers, code agents, tool loops, hosted shell/run/repair, V&V, closing review, failover, large-build artifact/provenance and task/role/attempt budgets. Independently completed tasks may be Batch-eligible; dependent code loops generally are not. |
| **Decision Lab / Test Bench** | Model auditions and evaluator usage where billable, batch-eligible independent cases, local Laya truth and existing cost/success evidence; Laya still **NOT QUALIFIED** until real answered/graded proof. |
| **Generate / Gallery / Radial destination** | Every image/edit/video/audio endpoint behind routing, export/poll, native-unit settlement, retained asset ownership; Radial visuals unchanged. Any unverified generative Batch discount remains unsupported/unverified at quote. |
| **TAI Test Lab / future companion** | Local speech and Ollama trace, realtime voice estimates and cap, preauthorized free search, asynchronous work proposals; **no live audio streaming through Batch**; no global listening/production autonomy. |
| **Background/invisible work** | Provider discovery/catalog, embeddings/indexing, summaries, verification, memory/context compression, hidden hosted tool execution, re-tries and settlement reconciliation. |
| **Compare** | **Owner-frozen**. Do not retrofit Compare presentation/modernized routing. Shared infrastructure must preserve existing behavior; issue `GEM-01c` remains documented as deferred. |

At final integration, no path may silently bypass the existing broker, finance records and capability/eligibility explanation when it consumes billable resources. If a provider's structural limitations prevent parity, preserve the standard path and label the specific missing coverage **OPEN / UNVERIFIED** with a path-specific fixture and exact owner-live proof needed.

### 3.3 Explicit estimator/tokenizer/readout audit — **do not miss the cheap-looking bypasses**

The source contains **more than one type of “estimate”**: tokenizer preview, conservative budget upper bound, creative native-unit price, and settled usage calculation. Those may look similar in the UI but **must not be collapsed into one guessed cached-token discount**. The builder must trace and test these additional real seams before changing a display or reservation:

| Exact v6.8.3.1 source seam | Current purpose to preserve | v6.8.3.2 parity requirement |
|---|---|---|
| `src/utils/chatWire.ts`, `src/utils/requestUsage.ts` (`estimateNormalizedUsage`, `requestPricingSnapshot`, `normalizedReportedUsage`), `src/utils/api.ts::requestEstimate()` | Normalized *wire* text/usage estimates and provider usage mapping | Feed the canonical quote with actual transport body, native dimensions and uncertainty; report *possible* reuse separately; do not reduce hard-wire bounds from a cache prediction. |
| `src/utils/billingEnvelope.ts::textAdmissionEnvelope()`, `src/utils/executionReservation.ts::boundedExecutionWire()`, `src/utils/inferenceBroker.ts::estimateTextRequestUsd()` | Conservative admission and bounded exposure | Gold-master invariants with optimization OFF/ON/UNKNOWN. Mode-specific quoted rates only affect admission if verified enforceable and owner-approved; no new refusal on savings or stale price. |
| `src/utils/hubModelContract.ts`, `src/utils/hubCost.ts`, `src/utils/ticketEstimate.ts`, `src/utils/hub.ts` | Hub/role model upper bounds, planned task dollars, tokenizer/heuristic estimates, eventual job spend | Keep planned vs reserved vs settled legible; provenance tags `tokenizer` vs `heuristic`; account for cache opportunity without claiming a smaller guaranteed maximum; preserve repair/closing/role spend. |
| `src/utils/roundtableAdmission.ts`, `src/components/RoundtableWorkspace.tsx` | Seat admission preview and model-specific approximate token count | Preserve currently working Roundtable upper-bound and posture semantics; add *optional* mode comparison in detail; never deny the entire Roundtable because a cache quote or savings calculation is unknown. |
| `src/pages/Chat.tsx`, `src/components/ProjectWorkspace.tsx`, `src/pages/GptAccount.tsx` | Per-chat/project/user tokenizer/readouts using `gpt-tokenizer` in places, explicitly approximate on non-OpenAI models | Do **not** relabel the GPT tokenizer as an exact Qwen/Claude/Kimi tokenizer. Show `estimated fresh/context/cache-eligible` separately from provider-reported `actual cached`; repeated prefix is a hypothesis until usage confirms it. |
| `src/utils/normalSurfacePricing.ts`, `src/utils/executionReceipt.ts`, `src/utils/pricingProvenance.ts`, `src/utils/pricingRegistry.ts`, `src/utils/exactPricing.ts` | Provider surface price availability, exact settled-rate authority, dated Published Pricing and provider rate overrides | A single exact-model/endpoint quote/settlement and source-date story; negative/unknown discounts visible, model/region scopes retained, rate-only ≠ execution support. |
| `src/utils/costs.ts::estimateCost()`, `src/utils/api.ts` image/video helpers and all `src/pages/{TextToImage,ImageToImage,MultiImageEdit,ReferenceToVideo,TextToVideo,ImageToVideo,VideoComposer,VideoContinue,VideoEdit,GptVideo}.tsx` | Image count, resolution, quality, duration, edits and async creative estimates | Native-media unit fields remain authoritative; applicable discounted processing mode appears in the quote **only** when the endpoint supports it; no generic tokenizer fallback for image/video. |
| `src/utils/runAppTool.ts`, `src/utils/embeddings.ts` | Tool-driven image generation and embeddings usage/estimated tokens | Tool-called generators and invisible embeddings must participate in the same eligibility, native-unit, usage and receipt flow; no untracked “cheap” tool bill. |
| `src/utils/tai/voiceReceipt.ts`, `src/utils/governor/{laya,luna}.ts`, `src/utils/telemetry.ts` | TAI local/voice and Decision Lab model execution spend → canonical ledger/telemetry | Distinguish realtime per-minute derived voice cost, truly local zero API, provider-billed file audio, cloud tests; Governor can *read* economics but not spend autonomously. |
| `src/utils/billingReceipt.ts`, `src/utils/ledger.ts`, `src/components/{RequestTracePanel,HubGlobalLedger,HubLedgerEvidence}.tsx` | The persistence→trace→Global Ledger/Published Pricing/Leaderboard bridge | Every new field reaches the right durable economic row and is shown with correct confidence; zero duplicate dollars between jobs/seats and children. |

**Acceptance mechanics:** For at least one normal text task, one agentic/tool continuation, one Roundtable seat, one Hub worker/verifier, one embedding or background task, one image/edit, one video and one TAI audio/session, create a deterministic **quote→wire→usage→settlement→readout** trace. Compare the same economic facts at the tokenizer preview (where shown), preflight estimate, strict budget admission, actual provider receipt, Request Trace, Ledger, Hub task/job, model pricing detail and Governor advisory input. **Every difference must be explained by confidence, scope, timing, or native billing units—not by a missing projection or alternate private rate table.**

---

## 4. Gate A — test qualification efficiency (foundation, before large provider changes)

**Why now:** v6.8.3.1 `scripts/run-suites.mjs` serializes 17 suites/~203 executables. `run-bundled-test.mjs` rebuilds each test with esbuild and launches a new Node child. The aim is to eliminate redundant **work** without deleting verification.

**Implement on the current scripts/manifest; don't invent a separate test framework.**

1. Instrument per-file **compile time, run time, total time, exit signal, pass/fail, fixture type**, CPU/memory and failure excerpt; emit one small machine-readable `qualification/timing.json`/`summary.json` plus full logs on disk. Use stable paths configurable by CLI; no need for Claude to poll/parse every file.
2. Add a **conservative test dependency/impact map**, preferably using esbuild's `metafile` actual resolved imports + declared non-static dependencies for styles, fixture JSON, scripts, shared registries, dynamic imports and provider manifests. Reverse-map changed source files to affected test files. Tests or dependencies changed, unknown dynamic paths, build scripts, global bootstrap, shared broker/budgets/finance/authority, suite registry or model contract authority → run defined broad/critical group or full suite, not a false narrow pass.
3. Implement **fingerprinted passing-result reuse for developer gates only**, with hash over test file, transitive runtime sources, loaders/plugins/runner version, test fixtures, source snapshots, Node/platform/esbuild version, relevant env/config flags, and base commit/tree. Dirty worktrees must be fingerprinted or explicitly noncacheable. Never reuse failures, interrupted, signaled, flaky, partially observed, or owner/provider-live statuses as PASS. If no valid fingerprint, run the test.
4. Preserve **test isolation**. Reuse compiled output when hashes match, but don't assume a shared Node process is safe. Source code under test can mutate global storage, ports, dates, IndexedDB facades and mocks. Time-bound and clean child processes; report killed/OOM/timeout distinctly. No `pkill` self-matching tricks. Avoid unconditional parallelization in the builder's previous ~1 CPU/4 GB environment. Benchmark concurrency 1 vs modest safe options only when resources allow.
5. Add `--impacted`, `--changed-since` (or equivalent), `--reuse-passes`, `--report`, `--no-cache`, `--full` CLI affordances with explicit printed **EXECUTED / REUSED / SKIPPED (not claimed) / FAILED / UNKNOWN** counts and reasoning. Keep existing `npm test`, `npm run test:suite` and release manifest semantics; `npm test` must **not silently become impact-only**.
6. Perform mutation/canary tests against known financial and Hub dependencies: change a shared broker or test fixture and ensure affected tests *run again*; change an unrelated CSS file and prove the impact selector does not overclaim; crash a test process and prove no success receipt/cached pass appears. Test baseline v6.8.3.1 known `HX-502` flakiness remains represented as a real nonpassing case, never auto-reused.
7. Produce measured **before/after wall time** on a representative unchanged slice plus an impacted edit slice; distinguish compile/process/AI-supervision. Do not claim 50% faster by analogy alone.

**Mandatory regression targets:** new files under `tests/bench-integrity/` + existing `permanent-suites.ts`, `full-release-execution.ts`, `build-contract.ts`; selected `tests/provider-wire/canonical-cost-authority.ts`, `hub-spend-authority.tsx`; `tests/hub-execution/502-complete-job.tsx` tracked separately as flaky/open.

**Gate A pass:** compiler/runner selected routes and real invalidation are proved, old CLI preserved, 17 suite IDs unchanged, no tests deleted, no extra user/Claude session handoff required. Commit. Use the improved selective runner during later gates; all prospective provider and finance changes invalidate their relevant baseline passes.

---

## 5. Gate B — canonical economics and non-disruption **before** mode optimization

**This gate is mandatory before any discounted Batch/Caching path can influence routing.** Lock the current Hub/Roundtable “optimization OFF” behavior as golden fixtures first.

### B1. Snapshot the protected baseline

Capture deterministic request shape, reservation, postures, funding-bounds and ledger/telemetry output in:

- Hub standalone Tesseract-like plan→work→V&V→recovery; cost-aware failover, bounded tool usage, unresolved usage, planner repair, owner accepted-with-exception. Do not fabricate Tesseract owner's saved files or repair its historical verifier.
- Roundtable two or more seats including Hard Stop/Advisory, one unknown-price tool, one tool continuation, one failed seat, one subsequent successful seat, and exact one-row-per-economic-request ledger behavior.
- Projects/Interact service fees and Gemini search free/charged/unknown scenarios; creative image/video native-units, interrupted job pending charges.

These fixtures must pass unchanged with optimizer flag false and unknown, even before the new UI appears.

### B2. Extend canonical quote and eligibility as a *pure, nonblocking* function

**Recommended boundary:** a small typed module adjacent to `exactPricing.ts`/`pricingRegistry.ts` (e.g. `src/utils/executionEconomics.ts` or `optimizationEligibility.ts`) that **reads** registry contracts and emits `EligibleStrategies`/`QuoteComparison`/reasons. It does **not** own budget, dispatch, provider credentials, user consent, ledger writes or asynchronous job state.

Inputs include exact provider/model/endpoint/region/account/modality, mode+date, actual capabilities, input/output token or native units, deadline, privacy/egress and permission restrictions. Output: standard quote (as before), eligible alternatives, unknown dimensions, source, cache break-even and cost-conservative bounds; `no optimization` is a valid ordinary result.

- Rate-only records do not become eligible for dispatch.
- For an exact unsupported combination (`fast+batch`, `batch+cache`, `gemini Interactions + explicit-cache`, no text discount for xAI image/video), return an explicit reason; **do not return NaN or `0`**.
- Validate `exactRates()` batch column availability before any `!` assertion turns into a numeric quote. Reconcile mode pricing with `providerApiPrice`/region/effective-date precedence; no override of correct base price by an older generic contract.
- Reuse `textAdmissionEnvelope`, `boundedExecutionWire`, `knownTextRequestUsd`, current provider-specific creative estimators and native unit contracts. Optimized quote failure must never block standard quote generation, and must not make a previously permitted request unbounded.

### B3. Single usage/receipt schema and settlement projection

Extend `UsageReceipt` and `LedgerRow` **additively**, without invalidating archived history. Suggested narrowly typed fields (names can adapt to conventions; semantics cannot):

`processingModeRequested`, `processingModeConfirmed`, `optimizationEligibility`, `eligibilitySourceAsOf`, `apiFamily`, `rateSnapshotId`, `region/accountScope`, `cacheStrategy`, `cacheReadTokens`, `cacheWriteTokens`, `cacheWrite1hTokens`, `cacheStorageUnits/Usd`, `cacheExpiry`, `batchInternalId`, `providerBatchId`, `batchChildId`, `batchStatus`, `originalEconomicRequestId`, `standardComparableUsd`, `optimizedDerivedUsd`, `providerActualUsd`, `projectedBenefitUsd`, `derivedComparativeBenefitUsd`, `providerConfirmedDiscountUsd` (if legitimately reported), `savingsConfidence`, `unknownCostDimensions`.

Canonical waterfall per trace/ledger/project/job/seat:

`standard comparable` → `mode-price delta` → `cache reads` → `cache-write/storage premiums` → `billable hosted tools` → `native media/runtime charges` → `provider reported / derived / unknown settled charge`.

- **Fix first:** `billingReceiptFields()` must propagate existing `cacheSavedUsd` **with the label “derived comparable savings”**, cache hit ratio if appropriate, and later new fields into durable ledger projection. `combineBillingReceipts()` must preserve mode/provenance with child-safe aggregation; don't sum `cacheHitPercent` across requests or double-count child charges.
- `frontierBilling.cacheUsageDetails()` continues derived counterfactual calculation only when a same-mode comparable price exists. Batch and cache effects attributed to distinct rows/buckets; not one multiplied discount asserted twice.
- Capture provider-side unknown tools, budget reservation/hold, delayed Batch settlement, pending/partial charges. Corrections append or reconcile by economic ID, not overwrite historical request facts without audit.
- Tokenizer/estimator integration: changes in cache-read/write accounting must propagate into current estimation displays *without* subtracting predicted hits from hard budget bounds. For providers without exact tokenizers, retain the conservative token-bound model and clearly label uncertainty.
- No rewrite of old ledger rows to add savings; missing evidence remains unknown. `0` is valid only for observed $0 API execution or a defensibly computed zero difference.

### B4. Financial UX in existing surfaces

**Use existing Global Ledger four-tab navigation and design system.**

- **Spend:** one compact “Optimization”/“Savings” line: recorded known spend, derived comparable benefit, outstanding unknown/pending count. Click expands cache reads vs write/storage premium, Batch/Flex delta, provider/model/surface filters. Show negative benefit without alarmist red. Unknown totals show “partly unknown,” not zero.
- **Published Pricing:** on expanded exact model/endpoint detail, compact **Standard / Cache / Batch / Flex / Off-peak** labels with source effective date, region, rate and `RATE_ONLY / ELIGIBLE / UNSUPPORTED / UNVERIFIED / OBSERVED` distinction. If not implemented, **no clickable Queue button**. Keep provider-native currency/unit and date; only derived USD where justified.
- **Request Trace:** requested/confirmed mode, cache hit/write, `estimated → reserved → settled`, comparison provenance, tool/native-unit details, Async pending/partial status, linked child attempts and batch ids; keep current trace access and no raw prompt/API key leakage.
- **Hub inspector/job:** same canonical readout by job, role, task, attempt, not a duplicate accounting console; don't treat optimization eligibility as job completion or verification.
- **Roundtable:** preserve compact speaker and spend controls; optional progressive detail in existing economics popover only. **No new pre-dispatch savings blocker** and no stale-display optimization chip.
- **Lessons/Leaderboard:** only show cost per independently verified successful task with sample/unknown labels, no fabricated “best model” from theoretical rates.

**Gate B required matrix:** with optimization OFF, ON-but-unsupported, ON-but-rate-only, ON-with-stale-price, ON-with-cache-write-premium, ON-with-unknown-hosted-tool price, ON-with-incomplete provider actual, ensure Hub and Roundtable remain operational and dollar-cap decisions match the preoptimization standard path unless an actually approved/verified wire mode deliberately differs. Propagate identity and receipt fields through Interact, Projects, Roundtable, Hub, Decision Lab, creative output and TAI cost readout.

**Gate B pass:** no changed Hub/Roundtable execution or finance semantics, truth-preserving receipt/ledger projection, compact mounted UI and deterministic matrix. **Commit and deliver a self-contained Gate B full-history bundle inline** with hash and resume file. Do not claim provider-live savings.

---

## 6. Gate C — real cache exploitation and discounted execution lanes

### C1. Provider-adapter eligibility: do not paste one JSON mode flag everywhere

**Follow the existing exact-model contract and provider sender, never a provider-wide Boolean.** For each named provider, write an adapter-specific request fixture showing exact endpoint, wire fields, response usage, mode rejection and fallback behavior. The following are target contracts from first-party research; they are not blanket statements for all models:

| Provider | Text/code/agent cache work | Discounted async/mode work | Critical negative / integrity test |
|---|---|---|---|
| **OpenAI GPT** | Preserve tested `openaiCacheOptions()` identities in API paths; verify which model generations accept key/TTL/explicit hints; cache stable system/tool/repository prefix, invalidate on model/prefix/permission changes. Newer cache-write premiums must count in break-even. | Actual Batch `/v1/responses`, `/v1/chat/completions`, `/v1/embeddings`, and eligible image generations/edits; Flex only for exact eligible models/endpoints. | `/v1/videos` listing ≠ usable production video discount without live model support; Batch ≠ streaming; no inferred hits/credits. |
| **Anthropic Claude** | Implement supported `cache_control`/automatic caching for stable system, tool definitions, documents and loops. Respect 5m/1h TTL, ordering, write premium, tool schema mutations and context limits. | Actual Message Batches lifecycle; allow documented Batch+cache stacking, including separate write/read and output accounting. | Tool fees and any unsupported server-tool/batch shape remain unknown or standard; do not assume every Claude model supports same TTL. |
| **Google Gemini** | Keep Interactions implicit caching on live chat. Exact eligible explicit cache object creation/use/expiry only through `generateContent`, never grafted onto Interactions. Track cache storage and hit usage. | Actual eligible `generateContent` Batch, including image generation where supported; separately evaluate Flex for nonurgent sequential agent work. | Gemini cached Batch reads may follow normal cached pricing rather than blanket additional 50%; no unsupported `explicit-cache` in Interactions. Preserve v6.7 modern Gemini transport. |
| **xAI / Grok** | For supported text API family use correct stable conversation or prompt cache identity; collect actual provider cached tokens and tool costs. | Batch only for exact eligible text models; image/video Batch may exist **without discount**, so label scheduling efficiency, not “50% saved.” | Disallow provider-wide Batch discount; no paid Grok live tests without owner consent. |
| **Alibaba / Qwen / Wan** | Use verified model+region caching; preserve account/region/native billing scope. Do not cross-share private context between scopes. | Batch on eligible Qwen text/multimodal/OCR/embeddings with out-of-order children. Generative image/video eligibility must be exact-model verified. | **Alibaba Batch excludes context-cache/free-quota combinations**; Wan models documenting no Batch stay unavailable; local CNY prices are not automatically USD. |
| **DeepSeek** | Preserve documented automatic prefix cache: stable tool/context ordering, returned hit/miss counts, peak/off-peak price. | Off-peak if precisely documented and date/time eligible; no invented Batch API if not verified. | No unsupported OpenAI `cache_control` or fabricated hosted native search. |
| **Kimi / Moonshot** | Observe cache reads/writes/TTL per qualified K model, preserving standalone Search Basic/Pro/fetch cost/tool results. | Source pricing rows are not a Batch execution endpoint; add only if first-party create/poll/cancel wire is independently verified. | Unverified Batch status shown as `RATE_ONLY/UNVERIFIED`, not usable discount. |
| **Z.ai / GLM** | Use observed cache-read usage and model pricing where supported. | No Batch execution promise without exact official endpoint+account availability. | Do not invent discount or pretend search metadata is tool results. |
| **Ollama / local** | Local prompt/context/model reuse where valid and qualified; measure wall time/resources if available. | No paid cloud Batch rebate invented; can group deterministic work locally without representing it as provider Batch. | `$0 provider API`, not `$0 total cost`; preserve model-quality qualification and task success. |

Relevant first-party source links and effective dates are in the accompanying research lock. **Before wiring each mode**, record URL, retrieval date, exact model IDs, region, rate, endpoint, expiry, incompatible tools and whether browser-side transport can securely support upload/job polling. If the transport requires server-side credentials or persistent execution, reuse the existing local-services/proxy boundary rather than exposing new secrets in frontend storage/network URLs.

### C2. One async lifecycle with provider adapters, not one new scheduler per surface

**Extend the existing request-trace, durable budget and async job/artifact stores with a small provider Batch lifecycle adapter**. Do **not** create a second Hub scheduler or a new autonomous Governor.

Minimum states (or equivalent existing vocabulary): `draft/quoted → owner-authorized → submitted? (ack-unknown distinct) → provider-accepted → running → partial → completed | failed | cancelled | expired | unknown-settlement → reconciled`.

Required semantics:

- Owner's real delivery preference/deadline permits queue; never auto-queue interactive text, tool-dependent code continuation, or realtime voice. Display standard NOW vs eligible LATER option only when beneficial and permitted.
- Per-line stable `custom_id` joined to exact action/parent/job/role/task/attempt and source revision; file upload/source checksums scoped; children reconcile by IDs regardless of completion order. Authorization envelope includes mode, provider/region, data egress/retention, deadline, costs and fallback.
- Persist provider batch ID and submission attempt **before assuming the request failed**. On lost acknowledgments or reload, poll/list/reconcile; no blind resubmit or duplicate ledger rows. Respect provider idempotency support when documented.
- Partial success, cancelled-after-billing, expired/unpriced, rate changes between quote and execution, storage charges, tool restrictions, unavailable output files, lost network, executor stop and asynchronous resumption all show truthful state, real provider units and an owner-action path.
- Existing Hub task and review states remain separate from transport: Batch completion is not artifact verification PASS. A provider batch awaiting results must not make Hub “Needs your attention” bounce or freeze unrelated tasks.
- Failed optional mode construction or rate lookup **before** dispatch: standard immediate flow proceeds if otherwise authorized. After possible submission: preserve outstanding exposure and seek reconciliation, not duplicate paid fallback.
- At minimum, implement deterministic, production-shaped submit→poll→collect→settle+reload/cancel fixtures for documented **OpenAI** and **Claude** text lanes, plus an exact-supported generative lane such as OpenAI image edits/generation and a qualified Gemini/Alibaba lane if the verified endpoint contract is available. Record other provider lanes individually as **IMPLEMENTED / RATE_ONLY / UNSUPPORTED / UNVERIFIED**; **do not claim universal Batch execution** from one provider's test. Any first-party-verified eligible production route that cannot be implemented in this version is an explicit blocker to the claim “all eligible discounted modes implemented”; surface it in final status, not as a silently deferred feature.

### C3. Request/estimator/budget dual-track regression (critical)

Run all named cases with: optimization OFF; eligibility UNKNOWN; provider returns no cached tokens; explicit cache creation costs more than no reuse; cached prefix mutated; Batch discount available but deadline urgent; Batch failed preflight; Batch accepted then network response lost; mixed tool charges unknown; Hub strict-cap near boundary; Roundtable advisory target exceeded but still metered; approved cost-aware failover but provider/region egress scope unchanged.

For each record **actual wire** (not just rate table), **standard admission decision**, optional optimized decision reason, reserved known worst-case, provider usage, partial tool/native bill, one settlement row, derived benefit and user readout. **If optimization-disabled standard path diverges from v6.8.3.1 baseline, Gate C fails.**

### C4. Preserve provider-live humility

Builders must perform **offline production-shaped adapter tests**, never secretly spend. Real provider cache hits, discounted Batch bills, account quota/region eligibility, free search allowance and provider credit balance require later **owner consent and controlled live tests**. Attach a minimal owner-smoke menu with projected per-test costs, hard ceilings where enforceable, and explicit expected provider traces; mark all unrun live integrations `OWNER-LIVE-PENDING`.

**Gate C pass:** documented exact-model/endpoint eligibility and negative assertions, actual production wire + durable lifecycle for agreed target lanes, bounded/non-disruptive standard fallback, receipt parity across the required dispatch matrix, no fake realized savings, no broken Hub or Roundtable. Commit; selective impacted checks only.

---

## 7. Gate D — provider tool-evidence parity + TAI stage polish

### D1. Search, fetch, native tools: one shared truthful evidence vocabulary

**Two separate requirements:** (a) adapter emits a grounded event when actual execution is observed; (b) UI attaches and replays it inside the correct assistant response. Existing multi-provider UI matrix injects synthetic events, which proves only (b). Add production-shaped provider response tests for (a) and then end-to-end (a)→(b).

Use the **existing `ChatToolEvent` / `ConversationEvidence` and current work log/receipt authority**. For provider events, include actual tool category (`web_search`, `x_search`, native fetch, function, code, unavailable), observed lifecycle status, source/citation links if returned, provider tool IDs/call IDs, provider-model-turn ownership and charge/confidence correlation. A provider may report a search count without links: render “Search executed · no citations returned” with provenance, not a fabricated source list. A tool being **enabled** is not proof it **ran**.

| Provider | Required fixture and truth |
|---|---|
| OpenAI | Completed hosted Web search with citations; completed search with *no* citations; streaming and settled usage; tool fee without a link; file/code tool distinction. |
| Grok | Web vs X search separate; count/no link; interrupted and no/unknown usage; no misattribution to another tool. |
| Anthropic | Server tool search/fetch success, empty, error, stream block updates and tool fees; correct continuation. |
| Gemini | Preserve Gate C inside-bubble behavior in Interact/Projects/Roundtable; search grounding/suggestions and consecutive streamed Gemini turns. No “orphan sibling.” |
| Kimi | Search Basic, Search Pro, URL Fetch, withheld/empty/failed/success; chronological work activity; real tool cost confidence. |
| Alibaba/Qwen | Actual native-search **response metadata** normalized when returned; unavailable/unsupported only when honestly known; not executing a local proxy because toggle exists. |
| Z.ai/GLM | Native search request vs observed output/metadata; unknown billing/tool counts remain labeled unknown. |
| DeepSeek | Client function-tool calls and their outputs; **no** fictional native hosted-search event on current API. |

Run each provider-shaped fixture through Interact, Projects and mixed-provider Roundtable streaming/reload/replay. Assert the exact turn/seat owns the evidence and there are no tool-event duplicates, orphan cards or misplaced charges. Compare untouched (`GEM-01c`). Do not wrap tool evidence in a second competing widget.

### D2. TAI Companion — four measured surgical changes (Test Lab only)

**Reference:** owner's accepted 2026-10-11 screenshots, `src/components/tai/TaiCompanion.tsx`, `TaiConversation.tsx`, `LabComposer.tsx`, `TestLab.tsx`, `TestLabShell.tsx` and `src/styles/57-v6831.css`. These were approved visually/functionally except for four refinements. **DO NOT REDESIGN ORB OR STAGE.**

**TAI-01 — genuinely centered, viewport-contained desktop stage.**

- Measure the full scroll-owner chain from global header → Studio page header → `test-lab` → `tl-layout` → `tl-workspace` → `.tai-panel` → `.taui-center` and stage/composer. Root cause is additive height (`58vh` render stage + greeting + composer + padding plus fixed headers), not solved by blindly hiding overflow or another global `height:100%`.
- At realistic desktop available heights (at least 1366×768, 1440×900, 1680×900, 1920×1080, owner wide view), keep the orb visually center stage, composer always reachable, no window/body/outer Test Lab scroll. Only `.taui-rail` and transcript/context panes scroll independently as necessary. Preserve scroll for mobile/narrow/accessibility/large text rather than clipping essential commands or consent.
- Remove duplicate permanent prose where content already appears in context/left rail; demote liveness technical status to compact contextual text. Keep current morning greeting and live status as appropriate; preserve all owner evaluation controls (can be in left pane scroll). Do not hide finance/voice consent.
- Use CSS grid `min-height:0`, measured available viewport chain, `minmax(0,1fr)` and bounded stage geometry, not guessed constant offsets. Keep the same React component tree hosting one `TaiCompanion` and **one Three.js canvas** across tabs/modes.

**TAI-02 — render stats in upper-right, immediately left of Voice & Session.**

- `.tai-hud` currently renders inside `.tai-stage-frame` (`TaiCompanion.tsx:410–435`) and is pushed to bottom center by `57-v6831.css:45`. Render the **same stats** from existing `TaiStats` (quality, FPS, energy, focus, bloom) in a small readout anchored to the upper-right *stage column* before the right rail, not clipped/masked by 3D frame's radial fade.
- Bound each label/value; no text may escape pill, including longer focus labels and auto mode. Use overflow/ellipsis+title or wrap at explicit responsive thresholds; preserve accessibility. Reuse one HUD data source—don't create an independent performance sampler. Minimized/expanded visual modes still work with existing readout behavior.

**TAI-03 — slash-command Tools moves to left TAI pane.**

- In `TaiStage`, `parts.tools()` currently lives in right `taui-rail-session` after session controls; place the **same `parts.tools()` element** in left `taui-rail-context` (after compact About status, before experiments/reactions or as a collapsed contextual section). Remove duplicate right instance. Existing `LabComposerHelp`, canonical `COMMANDS`, keyboard/focus behavior, /commands and consent remain untouched.

**TAI-04 — one polished destinations dropdown in composer.**

- Replace the six `QUICK` destination buttons in `LabComposer.tsx` with **one compact pill-style dropdown** designed after the current Composer/LocAI pill patterns, populated **from the existing command/destination registry** (no hardcoded duplicated destinations). Selecting an item **fills** the composer exactly as today; it never navigates, sends, spends or auto-executes. Preserve slash/autocomplete, role=combobox semantics, keyboard escape/arrow/enter, loading/no destination states and destination provenance.
- Polish the floating composer typography, spacing, responsive width, action hierarchy and bottom clearance. One tasteful control, not a new giant home-screen panel. Maintain the same `useLabComposer` authority and session-controller separation.

**TAI regression must prove:** one canvas instance across tab changes/expand/dock, owner command routes don't fire on dropdown choice, Apple/Grok voice session never starts by UI rerender, navigation stops microphone as before, consent change clears approval, paid tools stay off without authorization, Radial donut unchanged, responsive no clipping and keyboard/screenreader access. Owner screenshot review is still `OWNER-VISUAL-PENDING` until provided.

**Gate D pass:** provider evidence parity adapters and mounted hosts proven by real-shaped fixtures; stage four corrections pass mounted layout/component tests; no new global authority or significant design change. **Commit and deliver Gate D self-contained full-history bundle inline** with SHA-256 and `RESUME.md`.

---

## 8. Gate E — complete deterministic qualification once, release truth and delivery

### E1. Test execution policy optimized for owner budget

1. At all earlier gates, run **targeted tests and dependency-selected critical invariants**; reuse truly fingerprint-valid passing results. If a file changes after a test, rerun only the invalidated tests and critical dependencies. No builder habit of restarting the full suite because a CSS assertion failed.
2. **Freeze the graded commit, then run the full `17`-suite release manifest once** (plus typecheck/build, version check, hygiene). Capture `executed`, `passes`, `fails`, signals/timeouts, file/suite timings and environment, and ensure results are for **exact graded SHA/commit**. Any repairs create a new candidate; rerun invalidated tests before considering whether new full qualification is required for final release. Do not pretend that a modified candidate inherited a green full grid.
3. A flake such as inherited **HX-502** must be separately diagnosed and honestly preserved as FAIL/FLAKY/OPEN. A passing isolated retry is additional evidence, not erasure of the failed full-grid occurrence. No `test.skip`, fake fixtures, silent suppression, or deleting a permanent suite to game status.
4. Output compact JSON/Markdown qualification report and archived complete per-test logs. Do not make Claude babysit a long run; a cheaper model may optionally inspect a checkpointed report **without a required new owner volley or builder restart**. The build must complete without that handoff.
5. Keep current manifest authority in `src/utils/bench/suites.ts`; version bump **exactly v6.8.3.2** at final packaging, update master docs and release-specific `docs/V6_8_3_2_{CHANGELOG,ISSUE_STATUS,OWNER_SMOKE,QUALIFICATION}.md` (or current repository naming convention), reconcile source hashes. No inaccurate `RELEASE` wording until both deterministic and required owner-live gates actually pass.

### E2. Non-regression and acceptance grid (must be explicit in report)

| Required gate | Evidence |
|---|---|
| **HUB-P0** | Optimization OFF/ON-but-unsupported/unknown quote: Hub generates and executes legitimate plan→artifact→V&V without an optimization-caused budget refusal; no false complete/attention bounce. Standalone Inspect/Verification/Lineage, task inspector and artifact primary action still work. |
| **RT-P0** | Roundtable Hard Stop, Advisory, optional advanced authority, independent seats, tool continuations, spending popovers and failures retain v6.8.3.1 behavior. Optimizer cannot trigger a parallel threshold or provider-wide disable. |
| **PRICE-TRUTH** | Token bounds, cache read/write/storage, Batch/Flex and native media estimates propagate into quote/readouts; derived vs actual/unknown, rate date, region and provider source honest. Cache write premium can yield *negative* savings. |
| **LEDGER-PARITY** | Same economic request joins model/seat/job/task/attempt/trace/ledger/telemetry once; aggregate children count once; historical missing savings not backfilled as `$0`; tool fees, image/video/audio units and unknown balances not lost. |
| **CACHE-WIRE** | Stable prefix repeat hits only as provider reported; mutations, permission/model/region changes invalidate; supported providers' exact wire fields tested; no unsupported hints. |
| **BATCH-LIFECYCLE** | Exact endpoint allowed; requested→accepted→partial→settled; timeout/expiry/cancel/reload/ack-unknown, idempotency, out-of-order child results, no double-dispatch, no blocked unrelated work. |
| **EVIDENCE-PARITY** | Real-shaped GPT/Grok/Claude/Kimi/Qwen/GLM/Gemini/DeepSeek tool outcomes attach inside the corresponding assistant response through Interact/Projects/Roundtable, no Compare modernization. |
| **TAI-LAYOUT** | 4 accepted refinements; desktop no outer scroll/center orb; right HUD bounded, left tools, single registry-backed destination dropdown; stable canvas/voice session and owner consent preserved. |
| **TQE-INTEGRITY** | Test invalidation, fingerprint/exact environment, full release semantics, no tests deleted, measured time benefit, signal/OOM/timeout honesty. |
| **INHERITED OPEN** | HX-502, C-01, C-06, C-07, D-01, LY-02, paid Grok/Swift/owner-live and GEM-01c accurately remain open or pending unless separately proven. |

### E3. Minimal owner checks — *not an exhaustive smoke of unrelated surfaces*

Provide a single accessible smoke sheet; independent items can be run at owner convenience:

- **Free:** Test Lab TAI desktop/narrow screenshot showing centered stage, bounded HUD, tool-help in left rail and single destination pill dropdown; verify dropdown fills but never opens destination until explicit action.
- **Free:** Open retained standalone Hub/Tesseract and verify existing artifact/lineage/failed verifier, plus normal Hub budget posture without any optimization requested; a short Roundtable with a locally available seat if the owner wants an execution check.
- **Free:** Gemini, Kimi and other already-saved provider search transcripts in Interact/Projects/Roundtable; no live paid search required to check bubble ownership.
- **Optional *paid with separate owner approval***: (a) explicit cache-write/read pair, (b) one tiny eligible discounted text Batch/Flex, (c) one eligible image Batch, (d) optional provider-native nontext route, each with estimated maximum, destination/account scope and receipt expected. Without consent, mark `OWNER-LIVE-PENDING`, not failed and not passed.
- **Inherited free:** Apple session/stop/restart/voice selection, Swift warnings, Laya real small case, Hub long-board scroll measurements remain as documented v6.8.3.1; don't conflate new build scope with their qualification.

### E4. Packaging and inline checkpoints

**Gate B** and **Gate D:** commit source with clean tree, full-history self-contained `git bundle`, SHA-256, short `RESUME.md` identifying exact commit, test commands/results and unresolved owner-live checks; attach **inline**. No mandatory pause/owner reply between gates.

**Final:** deliver (1) `LocAI-studio_v6.8.3.2-final.zip` source, (2) full-history `.bundle`, (3) SHA-256 identity JSON, (4) resumable Markdown, (5) actual qualification/issue register. Validate ZIP root, version consistency, no `node_modules`, `dist`, `.locai`, secrets or local project artifacts; ensure clone/readability. Use the app's Release Bench promotion only if actually qualified and performed. If any non-negotiable claim is unfulfilled, label **CANDIDATE / BLOCKED**, include exhaustive issue IDs + proof/limitations, and **do not** imply completed optimization or release.

### E5. Build failure / budget contingency — no extra volleys

Keep progress in committed, externally restorable checkpoints. If a provider lacks verifiable docs or live account access: mark `UNVERIFIED`, leave standard path intact, add deterministic negative tests and owner-live procedure, continue without unrelated redesign. If the requested universal implementation proves materially larger than the available builder budget, deliver the most complete **honest candidate** with explicit `IMPLEMENTED/RATE_ONLY/UNVERIFIED/OPEN` per path, and preserve all existing safety. **Never silently defer eligible targets or weaken Hub/Roundtable to make the list look green.** No unnecessary chat roundtrips; only ask the owner about an unavoidable new authority/consent decision.

---

## 9. Targeted regression placement (reuse the permanent suites)

| Family | Existing regression anchors; add focused cases alongside them |
|---|---|
| Runner efficiency | `tests/bench-integrity/permanent-suites.ts`, `full-release-execution.ts`, `build-contract.ts`; use new test files for impact/cache invalidation, signal/timeout and report receipt. |
| Finance and Hub stop authority | `tests/provider-wire/canonical-cost-authority.ts`, `hub-spend-authority.tsx`, `hub-spend-truth.tsx`, `durable-hub-economics.ts`, `billing-allowance.ts`, `execution-cost-composition.ts`; `tests/hub-execution/502-complete-job.tsx` tracked as open flaky. |
| Roundtable | `tests/mounted-ui/v6821-spending-posture.tsx`, `v6821-roundtable-conversation.tsx`, `roundtable-presentation-scope.tsx`, `tests/surface-parity/conversation-workspace-lifecycle.tsx`. |
| Cache/Batch provider wire | `tests/provider-wire/cache-production-paths.ts`, `openai-settlement.ts`, `gemini-estimate-budget.ts`, `gemini-interactions-engine.ts` and new exact-provider submit/usage/negative combos; `tests/pricing/frontier-pricing.ts`, `service-prices.ts`, `canonical-registry.ts`. |
| Cross-surface evidence | `tests/surface-parity/gemini-evidence-in-turn.tsx`, `conversation-presentation-parity.tsx`, `conversation-workspace-lifecycle.tsx`, `moonshot-surface-integration.tsx`; new production-shaped per-provider wire→render tests. |
| Savings and pricing UI | `tests/mounted-ui/ledger-visuals.tsx`, `tests/pricing/published-exact-667.ts`, `tests/provider-wire/v682-pricing-economics.tsx`, `tests/surface-parity/exact-contract-parity.ts`. |
| TAI stage | `tests/mounted-ui/taui-stage.tsx`, `tai-companion.tsx`, `test-lab.tsx`, `tai-composer.tsx`, `app-root.tsx`, `tests/live-session/` (single-instance/audio consent). |
| Creative/native-unit | `tests/surface-parity/gemini-creative-closure.tsx`, `gemini-image-ui.tsx`, `tests/pricing/service-prices.ts` and dedicated native Batch image/edit wire fixtures where official mode is implemented. |

**Behavioral proof outranks source-string tests.** A source assertion that the string `batch` or `cache_control` exists is not evidence of a successful request contract. Mocks may validate request shape and lifecycle, **never** provider account eligibility, real batch throughput, actual discounts or Mac voice behavior.

---

## 10. Provider primary references and negative-contract examples

Read these alongside the retained consolidated research MD. Provider docs change; pin source date, exact mode/model/endpoint/region during Gate B/C.

- OpenAI prompt caching: https://developers.openai.com/api/docs/guides/prompt-caching ; Batch supported endpoints including responses/chat/embeddings/image generations/edits: https://developers.openai.com/api/docs/guides/batch ; Flex: https://developers.openai.com/api/docs/guides/flex-processing
- Anthropic cache/tool prefixes: https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-use-with-prompt-caching ; Message Batches & cache interaction: https://platform.claude.com/docs/en/build-with-claude/batch-processing
- Google caching Interactions vs GenerateContent: https://ai.google.dev/gemini-api/docs/caching ; Batch modes and stored-cache billing: https://ai.google.dev/gemini-api/docs/batch-api ; Flex: https://ai.google.dev/gemini-api/docs/optimization
- xAI prompt cache: https://docs.x.ai/developers/advanced-api-usage/prompt-caching ; Batch: https://docs.x.ai/developers/advanced-api-usage/batch-api ; actual model rates/discounts: https://docs.x.ai/developers/pricing
- Alibaba Batch **excludes context caching/free quota**: https://help.aliyun.com/en/model-studio/batch-inference ; model/region price eligibility: https://help.aliyun.com/en/model-studio/model-pricing
- DeepSeek automatic cache: https://api-docs.deepseek.com/guides/kv_cache/ ; Kimi: https://platform.kimi.ai/ ; Z.ai: https://z.ai/pricing

**First-party contract examples verified during planning:** OpenAI Batch documentation lists discounted image generation/edit endpoints; Alibaba docs explicitly prohibit Batch + context cache/free quota. These examples prove why family-wide batch multipliers are unsafe; they **do not** prove LocAI has already implemented either provider transport.

---

## 11. Final owner-facing success statement (don't exaggerate)

A truthful v6.8.3.2 delivery should be able to say:

> “LocAI still works normally if every optimizer is turned off. Its current request/price/ledger authority is unchanged. Every dispatch has an explicit eligible/unsupported/unverified cost strategy, verified caching is sent by the correct provider adapter, discounted asynchronous execution works for the documented integrated lanes, all expected and actual/derived savings have durable lineage, and the Global Ledger presents them compactly. Search/tool evidence survives from actual provider wire to the proper assistant bubble. TAI's accepted Test Lab stage is centered and polished. The test runner avoids repeated valid work but still fully qualifies the frozen candidate once. Everything requiring real paid calls, your Mac, or owner visual checks remains explicitly pending.”

If any clause isn't proven, say which clause failed, what still works, and what remains `CANDIDATE / BLOCKED`—**never** hide the qualification limit behind a passing count.

**North star:** *Least expensive qualified and authorized execution; maximum reuse of already-built LocAI infrastructure; no hidden spend, fabricated savings or performance; no fragile financial optimization that makes Hub/Roundtable stop working.*
