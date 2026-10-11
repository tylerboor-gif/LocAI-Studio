# LocAI v6.7.1 — COST TRUTH / RUNTIME-II / INTERACT COHERENCE BUILD PLAN
## A bounded hardening release from the promoted v6.7.0 tree

**Date frozen:** 2026-10-01  
**Target release:** `6.7.1`  
**Implementation mode:** isolated cloud engineering against the supplied promoted v6.7.0 archive  
**Starting archive:** `LocAI-studio_v6_7_0.zip`  
**Starting archive SHA-256:** `d7eb17870273d5091626e83e28e4adf01b4f07d17c7772c5af13fbed00768d50`  
**Starting package version:** `6.7.0`  
**Starting archive files:** `1,261`  
**Starting built `dist/`:** `96` files  
**Required delivery:** clean `LocAI-studio_v6_7_1.zip`, inner folder `LocAI-studio_v6.7.1/`  

**Primary predecessor plans:**
- `LocAI_v6_7_GEMINI_FRONTIER_DISCOVERY_SELF_BUILD_RELIABILITY_CLOSURE_PLAN_2026-09-29.md`
- `LocAI_v6_7_0_FINALIZATION_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-09-30.md`

**UI guidance to consult only where this plan changes UI:**
- `LOCAI_UI_UX_SKILL.md`
- `LOCAI_DESIGN_SYSTEM.md`

These two UI documents are living fallback guidance, **not immutable contracts**. Current implementation reality and this build plan outrank them.

---

# 0. RELEASE INTENT

v6.7.0 successfully landed the Gemini transport modernization, model-discovery qualification split, substantial Runtime-II work, and a promoted/qualified release. Owner live smokes after promotion exposed a smaller set of cross-cutting defects that now matter more than adding more surface area.

v6.7.1 has three release themes:

1. **TRUST** — Hub spend ceilings must be conservative against real provider billing, Runtime-II verification must catch capability mismatches before owner review, repair/revision provenance must be honest, and rejected work must remain visibly rejected.
2. **EFFICIENCY** — caching and token reuse become first-class spend optimization across providers, and GPT-6.1 Sol is integrated exactly rather than inheriting stale GPT-6 Sol assumptions.
3. **COHERENCE** — Interact navigation is visually brought back into the same design family as the rest of LocAI, and the cross-surface model-control mismatches found during v6.7 smoke are closed.

This is **not** a new architecture project. Do not reopen already-passed v6.7 work unless a task below requires a surgical change.

The release is complete only when:

- Hub accounting includes all billable usage dimensions that the active request path can observe;
- a Hub “hard” ceiling is enforced conservatively rather than trusting an incomplete post-hoc local cost calculation;
- caching is intentionally preserved and measured across providers instead of occurring only by accident;
- `gpt-6.1-sol` is fully integrated through shared registries/authorities and becomes the default GPT selection for **new** work;
- GPT-6.1 Sol’s exact reasoning/parameter/tool/pricing contract is identical across Interact, Projects, Roundtable, Compare and Hub/Squad;
- Runtime-II hidden verification cannot pass an artifact whose code/self-test uses an undeclared LocAI capability;
- owner revision, verifier repair and Lead review are separate provenance states;
- owner rejection remains visibly `Rejected` in the job/history UI;
- artifact review controls are compact and coherent, loading truth is visible, and a pinned interactive artifact can be downloaded as one artifact package;
- the known Gemini/Sonnet surface-parity regressions are repaired;
- the Interact provider/conversation rail retains its behavior while visually matching LocAI’s other navigation rails;
- targeted deterministic tests pass, then one typecheck and one full deterministic suite pass;
- no paid provider/browser smoke is performed by the builder;
- version/docs/release notes/package are updated from the exact final tree.

---

# 1. EXECUTION DISCIPLINE — CLOUD-SOL READ THIS BEFORE TOUCHING CODE

## 1.1 Stable cloud tree first

Unpack `LocAI-studio_v6_7_0.zip` into a **stable rooted cloud workspace**. Do not work from `/tmp`, transient overlays, disposable extraction folders or an ephemeral browser filesystem.

Before edits:

- verify the archive SHA above;
- verify `package.json` is `6.7.0`;
- verify the shipped archive contains no `.git`, `node_modules` or `.locai`;
- initialize/restore a local git history inside the stable cloud tree;
- commit an untouched baseline checkpoint.

Maintain a short resume note in a stable path outside transient output. A one-word `resume` must put the next turn back at the exact current checkpoint without re-reading the whole repo or redoing research.

Commit after each major phase in §12.

## 1.2 No broad audit

Do **not** perform a fresh audit of all v6.7, all providers, all model pickers, or all Hub behavior.

The owner and prior builders already did that work. Inspect only:

- files named in this plan;
- direct callers/consumers required to make the named fix correct;
- tests necessary to prove the named acceptance criteria.

Do not go on exploratory architecture expeditions.

## 1.3 No paid/provider calls

Make **zero paid inference calls**.

Do not call OpenAI, Anthropic, Google, xAI, Kimi, DeepSeek, Z.ai or Alibaba to prove this build.

Use:

- existing fixtures;
- fake/mocked fetch;
- deterministic request-shape tests;
- mounted component tests;
- typecheck;
- build;
- existing Test Bench only where this plan explicitly requires it.

Owner live smokes remain owner work after delivery.

## 1.4 No browser/computer-use smoke

Do not run cloud-browser, local-browser or computer-use visual smokes.

UI changes must be reasoned from the current source and the two Project design guides named above. Do not request screenshots. Do not redesign unrelated surfaces.

## 1.5 Provider facts are frozen here

The OpenAI GPT-6.1 Sol facts in §4 were verified against current first-party OpenAI documentation on 2026-10-01.

Do not spend turns re-researching them unless the current code or an official first-party response presents a direct contradiction that blocks implementation. If that happens, stop and report the exact contradiction rather than silently inventing a new contract.

For caching on providers other than OpenAI, prefer **existing LocAI provider authorities and already-recorded provider behavior**. Do not introduce speculative cache directives merely because a provider has a concept called caching.

## 1.6 No scope deferral

Do not “defer” a required item in this plan merely to obtain a green suite or release state.

If a required item genuinely cannot be implemented safely in the existing architecture, stop and explain the exact blocker. Do not weaken acceptance criteria through an errata written by the builder.

## 1.7 Preserve already-good v6.7 systems

Do not rewrite unless this plan explicitly requires a surgical change:

- `geminiTransport.ts` / Gemini Interactions engine;
- the qualified-vs-discovered lifecycle architecture;
- Projects/Roundtable Gemini sender/context work;
- Sonnet 5.5 exact provider contract itself;
- Runtime-II sandbox/host bridge generally;
- Hub contained workspace architecture;
- existing Test Bench claim machinery;
- top-bar navigation;
- Projects navigation;
- Generate navigation;
- Gallery/Accounts navigation;
- existing provider-color system;
- existing dark/light theme system.

---

# 2. SOURCE-GROUNDED STARTING FINDINGS

These are the concrete v6.7.0 defects this build exists to close.

## 2.1 OpenAI settlement omits a billable cache-write dimension

Relevant current paths include:

- `src/utils/api.ts`
- `src/utils/requestTrace.ts`
- `src/utils/requestUsage.ts`
- `src/utils/inferenceBroker.ts`
- `src/utils/exactPricing.ts`
- `src/utils/openai.ts`
- `src/utils/telemetry.ts`
- `src/utils/ledger.ts`
- `src/utils/hubCost.ts`
- `src/utils/hubPreflight.ts`
- Hub spend/ledger UI consumers

Current exact pricing already has `cacheWrite` support and `exactCostUsd(...)` can price `cacheWriteTokens`, but the active OpenAI Responses usage parser only records:

- input tokens;
- cached input tokens;
- output tokens;
- reasoning tokens;
- selected hosted-tool counts.

It does **not** currently carry OpenAI `cache_write_tokens` through the shared receipt/telemetry path.

Owner evidence from the promoted v6.7 live Hub smoke:

- LocAI attributed roughly **$0.18** to the GPT-6 Sol portion;
- the owner’s official OpenAI console showed roughly **$0.29**.

Do not assume cache writes explain the entire difference. Treat the discrepancy as proof that LocAI’s local derived USD can diverge materially from provider billing.

## 2.2 Hub “hard ceiling” depends on local estimate + local settlement

`src/utils/inferenceBroker.ts` reserves `estimatedCostUsd` and later commits `usage.usd`, `usage.estimatedUsd`, or the preflight estimate.

That means a ceiling is only as truthful as:

1. the reservation envelope before the call;
2. the usage dimensions captured after the call;
3. the price/tier authority used to convert them.

A missing billable dimension can therefore understate both spend and remaining headroom.

This is a **P0 accounting/governance defect**.

## 2.3 Caching exists in pieces but is not treated as a product-wide optimization concern

The repository already contains:

- cached-input pricing in multiple provider authorities;
- cache-write pricing in exact contracts;
- provider usage fields for cache hits in some senders;
- Anthropic cache contract facts;
- Gemini cache pricing;
- Kimi cache-hit pricing;
- OpenAI cached-input settlement;
- provider continuation paths that naturally repeat large prompt prefixes.

But LocAI does not yet enforce a consistent rule that request construction should preserve reusable prefixes, stable tool order and provider cache identity wherever possible.

v6.7.1 must make cacheability an explicit **spend optimization invariant**, without inventing unsupported provider behavior.

## 2.4 GPT-6.1 Sol is discovered but not qualified/integrated

The canonical model-discovery system correctly detected `gpt-6.1-sol` as a new OpenAI model after v6.7 loaded.

It must now receive an **exact curated integration** and become the preferred/default GPT for new work.

Do not let raw provider discovery itself qualify the model. This build deliberately performs the qualification by adding exact contract/profile/pricing/tool authority and deterministic tests.

## 2.5 Runtime-II verifier passed an artifact with missing required capabilities

Owner Chess smoke proved:

- generated `chess.js` used `state.read`, `state.write` and `model.invoke`;
- generated `locai.runtime.json` declared only `model.invoke`;
- hidden verification still passed the artifact and sent it to owner review;
- owner preview correctly denied undeclared `state.read` / `state.write`;
- the user’s move rendered, persistence failed, and Grok was never invoked because execution stopped after the denied write.

The sandbox was correct. The artifact worker made a mistake. **The verifier failed to catch the worker mistake.**

## 2.6 Owner revision is mislabeled as Lead closing review repair

Current owner `Revise` flow routes through generic closing-review repair machinery. The UI/log/worker prompt can therefore say:

> Repair: closing review 1

or even:

> The Lead’s closing review said…

when the Lead did not say anything. This is false provenance.

A verifier failure on the owner-requested revision can then spawn a second automatic repair with nearly the same label, creating two “closing review” repair cards and confusing lineage.

## 2.7 Repair can optimize to the verifier instead of the owner’s requested outcome

Chess revision sequence proved:

1. owner requested canonical state read/write capabilities;
2. first repair added them in an invalid top-level manifest shape;
3. verifier correctly rejected the obsolete shape;
4. automatic repair removed those keys entirely, restoring a manifest that again declared only `model.invoke`;
5. hidden verification passed because its required capability set still omitted state read/write;
6. the artifact remained broken.

The repair loop therefore converged toward an incomplete verifier rather than toward actual user intent.

Fixing §2.5 must make this impossible for the Chess case; provenance/repair semantics must also become honest.

## 2.8 Rejected jobs end terminally but do not remain visibly “Rejected” enough

Current owner rejection records `objectiveDisposition: 'rejected'` and artifact acceptance `rejected`, then terminalizes the job as `done`.

That is valid scheduler state, but product presentation can collapse a rejected job into generic `Complete` history.

Terminal lifecycle may remain `done`; **display outcome must remain Rejected** in job header/list/archive/history surfaces.

## 2.9 Artifact owner-review UI is visually over-layered

Owner smoke found:

- review controls wrapping to two rows;
- redundant `Open artifact` while already in Artifact view;
- multiple sticky/overlay layers fighting for foreground priority;
- sticky artifact/review UI remaining visually attached while scrolling;
- perceptible artifact bootstrap stutter without the intended loading treatment;
- long worker/review controls crowding the runtime canvas.

This is a contained Artifact/Review UX cleanup, not a Mission Control redesign.

## 2.10 Artifact download is file-oriented, not artifact-oriented

LocAI internally has a pinned immutable artifact revision with files + manifest + verification identity, but owner UX primarily downloads loose files.

v6.7.1 should add the bounded first step:

> **Download artifact package**

No app store, installer or import ecosystem is required.

## 2.11 Cross-surface model-control parity still drifts

Owner v6.7 live/visual smokes found:

- Gemini saved system prompts render as an awkward expanded stack instead of the compact shared interaction used elsewhere;
- Projects showed Gemini Temperature where Interact correctly did not for the same exact model contract;
- Hub crew card represented Gemini 3.8 with generic Effort / “Thinking not available” instead of the exact Low/Medium/High Thinking contract;
- Roundtable Sonnet 5.5 did not expose the valid lowest/no-up-front-thinking state;
- Compare still exposed deprecated `gemini-2.5-flash-image`;
- Gemini generative composers expose `Video → Image · Google Files upload` as visible provider plumbing across inappropriate surfaces;
- Omni preflight status is placed in the composer hierarchy instead of beneath/adjacent to Generate;
- Omni Tips remain technically true but fail to explain the product-level difference between Omni and Veo clearly;
- Agentic Behavior explanatory text can overflow/become unbound;
- a Gemini tool-heavy turn that hits the round ceiling dead-ends instead of attempting a final synthesis from already-gathered evidence.

## 2.12 Interact navigation works but visually diverges from every other LocAI sidebar

Relevant paths:

- `src/components/StudioSidebar.tsx`
- `src/components/ConversationNavSiblings.tsx`
- `src/utils/conversationStore.ts`
- `src/pages/Chat.tsx`
- current nav CSS, especially `src/styles/19-v642.css`, `22-v644.css`, `29-v662.css`, `32-v6651.css`, `33-v6652.css`, `34-v6653.css`, `35-v666-corrective.css`

Current behavior worth preserving:

- provider accordion/grouping;
- current conversation child;
- conversation picker/slideout;
- New Chat behavior;
- durable conversation store;
- rename/archive/delete actions;
- provider navigation memory.

Current defects:

1. provider badge count is intended to mean **active conversations for that provider**, but current counting can include meaningless placeholder rows and does not share the same semantic filter as the displayed current-conversation logic;
2. child conversation rows look like a bespoke form/dropdown layer rather than LocAI navigation children;
3. conversation title/actions are redundantly represented in the left rail hierarchy instead of being cleanly reflected in the Interact header row;
4. provider header/chat canvas has a visible seam/divider inconsistent with the continuous surface field used elsewhere.

---

# 3. NON-GOALS

Do **not** implement any of the following in v6.7.1:

- OpenAI Luna/Decisions API integration;
- a new Jev integration;
- universal composer / intent router;
- Gemini Computer Use;
- Fast/Flex/Batch user-facing controls;
- automatic service-tier decisioning;
- v6.9 Jarvis visual work;
- global Mission Control redesign;
- full artifact installer/import marketplace;
- broad archive retention/pruning system;
- new provider research sweep;
- full rewrite of pricing architecture;
- replacing IndexedDB persistence;
- re-running the entire original v6.7 qualification program.

**Naming decision only:** future LocAI product discussions should call the decisioning/intelligence-governor layer **Luna**. v6.7.1 does not wire the Decisions API. Existing Jev references need not be mass-renamed unless a currently visible product label would otherwise be misleading.

---

# 4. FROZEN GPT-6.1 SOL CONTRACT — DO NOT RESEARCH AGAIN DURING BUILD

First-party OpenAI facts verified 2026-10-01 against the official GPT-6.1 Sol model page, GPT-6 migration guidance, pricing page and prompt-caching guide.

## 4.1 Exact identity and capability facts

**Exact model ID:** `gpt-6.1-sol`  
**Product label:** `GPT-6.1 Sol`  
**Positioning:** Near-Astra performance for complex coding, computer use and professional work at lower cost.  
**Context window:** `1,050,000` tokens  
**Provider max output:** `128,000` tokens — internal model contract only; **do not restore a user-facing Max Tokens knob**  
**Knowledge cutoff:** 2026-04-30  
**Input modalities:** text + image  
**Output modality:** text  
**Audio:** unsupported  
**Video:** unsupported  
**Streaming:** supported  
**Function calling:** supported  
**Structured outputs:** supported  
**Fine-tuning:** unsupported  

**Reasoning effort values:**

- `low`
- `medium` — default
- `high`
- `xhigh`
- `max`

`none` and `minimal` are **not supported** and return an error.

LocAI UI mapping may continue its human label convention:

- Low → `low`
- Medium → `medium`
- High → `high`
- Extra → `xhigh`
- Max → `max`

There must be **no Off** reasoning option for this exact model.

## 4.2 API/parameter rules

Use **Responses API** for tool calling.

Chat Completions may be used for plain no-tool requests if the existing transport architecture still needs it, but do not use Chat Completions for GPT-6.1 Sol tool calling.

Because GPT-6.1 Sol never supports `reasoning.effort: none`, do **not** send:

- `temperature`
- `top_p`
- `top_logprobs`
- Chat-Completions `logprobs`

for normal GPT-6.1 Sol requests.

Do not render a Temperature control on any LocAI surface for this exact model.

OpenAI also documents `reasoning.mode: "pro"` as independent from reasoning effort. Record support in the model authority if the existing schema can represent it without a new UI. **Do not add a new Pro-mode toggle in this patch.**

If effort changes mid-conversation on a compatible standard single-agent Responses flow, prefer the provider-supported `configuration_update` mechanism where LocAI’s current request model can do so safely, because rewriting request-level effort can break the reusable prompt prefix. Do not force this into flows whose current continuation architecture cannot safely represent it.

## 4.3 Tools

GPT-6.1 Sol supports these OpenAI-hosted tools via Responses:

- Web Search
- File Search
- Image Generation
- Code Interpreter
- Hosted Shell
- Apply Patch
- Skills
- Computer Use
- MCP
- Tool Search

It also supports ordinary custom function calling.

Rules for LocAI:

- feed these facts through the existing shared tool/capability authorities;
- do not create a GPT-6.1-specific hardcoded tool rail;
- provider-hosted File Search remains distinct from LocAI’s own local/project file functions;
- LocAI file/edit/computer functions remain governed by LocAI surface/role authority;
- record supported hosted tools even if LocAI does not yet expose every one as a toggle;
- do not add a new hosted-tool feature family solely because GPT-6.1 supports it.

## 4.4 Standard pricing — short context (`<= 272,000` input tokens)

Per 1M tokens:

| Processing | Input | Cached input | Cache write | Output |
|---|---:|---:|---:|---:|
| Standard | $2.00 | $0.10 | $2.50 | $10.00 |
| Batch / Flex | $1.00 | $0.05 | $1.25 | $5.00 |
| Fast | $4.00 | $0.20 | $5.00 | $20.00 |

## 4.5 Long-context pricing (`> 272,000` input tokens)

The higher rate applies to the **entire request**.

| Processing | Input | Cached input | Cache write | Output |
|---|---:|---:|---:|---:|
| Standard | $4.00 | $0.20 | $5.00 | $15.00 |
| Batch / Flex | $2.00 | $0.10 | $2.50 | $7.50 |
| Fast | $8.00 | $0.40 | $10.00 | $30.00 |

Regional processing adds a **10% premium where applicable**.

Fast is 2× Standard. Batch and Flex are 50% below Standard.

**v6.7.1 policy:** register these pricing modes correctly in shared exact pricing, but do **not expose Fast/Flex/Batch as user controls yet**. Current user-facing work should remain on LocAI’s ordinary/default processing lane.

## 4.6 Prompt caching facts relevant to implementation

For GPT-5.6 and later, including GPT-6.1 Sol:

- minimum reusable prefix for prompt caching is `1,024` tokens;
- cache writes are billed at `1.25×` standard uncached input;
- GPT-6.1 Sol cache reads are `0.05×` standard input (`$0.10/MTok` on short-context Standard);
- request stability matters: changing model, tool definitions/order, parallel-tool setting, structured output schema, reasoning effort, verbosity or compaction can change/break the reusable prefix;
- OpenAI supports explicit cache boundaries/options on modern GPT models;
- current migration guidance uses `prompt_cache_options.ttl: "30m"` for the modern cache TTL configuration;
- Tool Search can preserve cache by loading deferred tool definitions at the end of context instead of placing every tool schema in the reusable prefix.

Do not optimize caching by changing semantic behavior. Stable semantics first; stable serialization second.

---

# 5. P0 — BILLING TRUTH + HUB CEILING INTEGRITY

This is the highest-priority phase.

## 5.1 Extend the normalized usage contract

Relevant files likely include:

- `src/utils/requestTrace.ts`
- `src/utils/telemetry.ts`
- `src/utils/requestUsage.ts`
- `src/utils/api.ts`
- provider sender/settlement helpers
- `src/utils/exactPricing.ts`

Add first-class fields where applicable for:

- `cacheWriteTokens`
- provider `serviceTier` / processing tier receipt
- existing `cachedInputTokens`
- existing `reasoningTokens`
- existing known provider tool/service units

Do not overload cached-input tokens to mean cache writes.

For OpenAI Responses, parse the provider’s cache-write usage field from every terminal/event usage shape the current parser already accepts. Preserve current interrupted-stream settlement behavior.

If the provider exposes additional usage fields that current code already receives structurally but ignores, carry only those needed for exact pricing in this patch. Do not add a giant provider-usage schema rewrite.

## 5.2 Use `exactRates` / `exactCostUsd` as the canonical OpenAI frontier settlement authority

Do not duplicate a GPT-6.1 arithmetic branch in `api.ts`.

Where an exact OpenAI frontier contract exists, settlement should use the exact contract with:

- fresh input;
- cached input;
- cache-write input;
- output/reasoning billed at output rate;
- long-context tier;
- processing tier if explicitly known/supported;
- regional multiplier if the configured endpoint/deployment authoritatively requires it;
- known hosted-tool fees already captured by the sender.

If a billable dimension is unresolved, the request must be marked **Unknown/derived-incomplete**, not confidently exact and not `$0`.

## 5.3 Fix confidence language

Current product copy often says “actuals come from provider usage.” Preserve the distinction:

- **provider-reported USD actual** — only when the provider returns dollar cost directly;
- **derived from provider usage** — provider token/tool counts × LocAI’s exact dated pricing authority;
- **estimated** — preflight/request-size estimate;
- **unknown** — insufficient billable detail.

Do not imply OpenAI returned a dollar amount when LocAI calculated it locally from token counts.

You do not need to make every spend chip verbose; details/tooltip/ledger can carry the confidence label.

## 5.4 Conservative Hub hard-ceiling reservation

Relevant paths:

- `src/utils/inferenceBroker.ts`
- `src/utils/hubCost.ts`
- `src/utils/hubPreflight.ts`
- request-usage pricing snapshot helpers
- Hub role/job budget construction

The Hub job/role ceiling is intended to be a real safety bound.

For exact metered models, reservation must use a **conservative cost envelope**, not an optimistic likely cache hit.

At minimum:

- preflight does not assume cache hits;
- where cache writes can cost more than fresh input, the reservation must not under-reserve merely because the prefix might be cached;
- apply the long-context tier when estimated/request input crosses its threshold;
- include known mandatory service/tool fees;
- include every request/continuation/retry separately;
- overlapping role + job ceilings remain atomic as today.

If a request cannot be conservatively bounded under an enabled hard ceiling because a necessary price/tool fee is unknown, fail closed with the existing Unknown-pricing budget behavior rather than silently sending it.

### Internal output bound

Where the provider contract exposes a hard output-token cap and LocAI knows the remaining dollar headroom, it is acceptable to derive an **internal provider output bound** from the remaining spend envelope so a single request cannot mathematically exceed the ceiling.

This is internal governance. **Do not restore a user-facing Max Tokens control.**

Do not over-constrain routine requests if existing conservative reservation + provider output contract already proves the ceiling.

## 5.5 Resume estimate honesty

A model-backed `Resume` action must never display `est $0.00` merely because the stale task has no new estimate yet.

Required behavior:

- compute a conservative continuation/resume estimate when sufficient context exists; or
- display `Estimate pending` / `Unknown estimate`.

Only genuinely no-cost/local work may show `$0.00`.

## 5.6 Price propagation

Any corrected pricing/usage fields must flow consistently to:

- Hub task/job spend;
- role spend;
- job headroom;
- request trace;
- Global Ledger;
- session/lifetime spend where those existing consumers use the shared ledger;
- Published Pricing where applicable;
- resume/retry estimate surfaces.

Do not build another Hub-private price table.

## 5.7 Tests

Add focused deterministic tests proving:

1. OpenAI cache-write tokens are parsed and priced separately from cached reads.
2. GPT-6.1 Sol short-context exact settlement uses `$2 / $0.10 / $2.50 / $10` correctly.
3. `272,000` input tokens remain short-context; `272,001` uses long-context rates for the whole request.
4. an unknown billable component cannot be represented as exact `$0`.
5. a hard-ceiling reservation cannot assume a cache hit.
6. a request that cannot be safely bounded under the ceiling is refused before network dispatch.
7. resume with unknown cost never renders `est $0.00`.
8. interrupted OpenAI response settlement still records non-zero estimated/derived spend rather than regressing the v6.6.6.9 fix.

Extend existing pricing/provider-wire/Hub budget suites. Do not build an unrelated new framework.

---

# 6. GLOBAL CACHING + TOKEN OPTIMIZATION

Treat this as a **cross-provider engineering invariant**, not a new user feature.

## 6.1 Core rule

When two requests are semantically equivalent, LocAI should serialize their stable prefix as consistently as practical so the provider has the best chance to reuse its cache.

Prefer this ordering where the provider/request schema allows it:

1. stable product/system instructions;
2. stable role instructions;
3. stable tool definitions in deterministic order;
4. stable project/repo/reference context;
5. conversation history/continuation state;
6. newest dynamic user/task material last.

Do not reorder content when provider semantics or tool behavior require another order.

## 6.2 Deterministic tool order

Shared tool arrays must be stable for equivalent capability sets.

Do not generate tool schemas from unordered object/set traversal if order can change between turns.

Changing one enabled tool may legitimately change the prefix. Merely re-rendering/reloading should not.

## 6.3 Stable cache identity

Where an existing provider API supports an explicit prompt/cache key and LocAI can derive one from stable conversation/project/role identity without leaking content, use a stable key.

For OpenAI modern GPT flows, add/support `prompt_cache_key` / modern cache options where the existing API wrapper can do so safely.

Do not use raw prompt text as the persisted key.

## 6.4 OpenAI explicit cache behavior

For GPT-6.1 Sol and other compatible modern GPT models:

- keep reusable prefixes stable;
- use a sensible stable cache key for a continuing conversation/Hub role task;
- use the modern 30-minute cache TTL option when compatible with the current sender;
- do not force explicit cache writes on tiny prompts below the provider cacheable threshold;
- do not churn request-level reasoning settings when a `configuration_update` can preserve the prefix safely;
- do not enable Tool Search globally in this patch solely for token savings, but record/support the model capability so Luna/agent plumbing may use it later.

## 6.5 Anthropic/Gemini/Kimi/xAI and other providers

Do not invent a universal fake cache body field.

Instead:

- preserve any provider-native caching already implemented;
- stabilize LocAI-controlled prefix/tool ordering around it;
- retain provider-specific cache-read/write usage fields already available;
- expose unknown cache behavior as Unknown rather than assuming a discount;
- prefer existing continuation envelopes/state IDs where they reduce retransmission without weakening LocAI’s own replay authority.

If a provider already records exact cache-write/read rates in LocAI’s model contract, make sure settlement consumes the corresponding provider usage when available.

## 6.6 Telemetry for savings

Extend telemetry/ledger details enough to answer:

- fresh input tokens;
- cache-write tokens;
- cache-read/cached input tokens;
- output/reasoning tokens;
- cache hit percentage where meaningful;
- derived spend saved versus the same request priced as uncached fresh input, when this comparison is mathematically well-defined.

Do not turn Global Ledger into a giant new dashboard. A compact detail/summary is enough.

## 6.7 No Fast/Flex/Batch UI yet

Register pricing truth so future Luna routing can use it.

Do **not** add user-facing Fast/Flex/Batch switches in this version.

Do not silently move existing work onto a different service tier in the name of savings.

---

# 7. GPT-6.1 SOL — EXACT INTEGRATION + NEW GPT DEFAULT

## 7.1 Shared authorities only

At minimum inspect/update the existing authorities that already define GPT-6 Sol:

- `src/data/exactModelContracts.ts`
- `src/utils/openai.ts`
- `src/utils/modelCapabilities.ts`
- `src/utils/modelProfile.ts`
- `src/utils/exactPricing.ts`
- `src/utils/pricingRegistry.ts`
- `src/utils/pricingProvenance.ts`
- provider/roster/selectability authorities
- shared Interact capability/tool authorities
- Hub roster/model policy/contract authorities
- current provider picker/catalog definitions

Do not sprinkle `if (model === 'gpt-6.1-sol')` across pages unless an adapter boundary genuinely requires one.

## 7.2 Exact contract

Add a first-class exact model contract using §4.

Required key differences from GPT-6 Sol:

- cached input `$0.10`, not `$0.20`;
- no `none` reasoning effort;
- no `minimal`;
- no Temperature/top-p/logprob sampling in normal reasoning mode;
- tool calling requires Responses;
- full hosted-tool capability list is known;
- same 1.05M context and 128K provider output ceiling;
- long-context/cache-write/Fast/Batch/Flex rates differ through the exact contract.

Do not inherit unsupported parameters from `gpt-6-sol` by family regex.

## 7.3 Default/model ordering policy

For **new** GPT work:

- `gpt-6.1-sol` becomes the preferred/default GPT model where `gpt-6-sol` was the ordinary Sol/default frontier choice;
- place it above old `gpt-6-sol` in appropriate new-model selectors;
- retain `gpt-6-sol` as selectable/historical where still supported;
- do not mutate stored conversations, saved jobs, previous Hub runs or historical metadata to the new model;
- do not silently rewrite a persisted user choice.

Do not replace Astra’s explicit “most capable” role if the surface intentionally defaults to Astra for a quality-first workflow. The requirement is: **where the product default/current Sol choice is GPT Sol, use GPT-6.1 Sol for new selections.**

## 7.4 UI parameter contract

Every surface must derive from the same exact authority:

- Interact
- Projects
- Roundtable
- Compare
- Hub / Squad role model controls

Expected reasoning UI:

> Low · Medium · High · Extra · Max

No Off.

No Temperature.

No user Max Tokens.

If verbosity is already a shared GPT control, preserve its existing supported behavior; do not invent a new model-specific implementation.

## 7.5 Tool contract

GPT-6.1 Sol should inherit **LocAI’s existing tool presentation/permission architecture**, with exact capability facts from §4.

Do not confuse:

- OpenAI File Search hosted vector-store tool;
- LocAI files/project/repo functions;
- OpenAI Computer Use;
- LocAI’s own computer/action tooling.

Each remains independently permissioned.

## 7.6 Discovery / qualification

After this exact integration lands:

- canonical model discovery record for `gpt-6.1-sol` may transition from Awaiting qualification to integrated/supported according to the existing lifecycle rules;
- no separate New Models store;
- no “listed = supported” shortcut;
- add a deterministic fixture proving this exact ID becomes production-selectable only because its authorities now qualify it.

## 7.7 Pricing everywhere

Exact GPT-6.1 Sol pricing must appear through the same shared authority in:

- Interact composer estimates;
- Projects/Roundtable spend estimates where applicable;
- Compare usage/cost;
- Hub preflight and actual/derived settlement;
- Hub role estimates;
- session spend;
- Global Ledger;
- lifetime spend;
- Published Pricing.

Do not leave cache-write and long-context rates hidden in one registry while another consumer still uses `[input, output]` only.

## 7.8 Tests

Add exact assertions for:

- model identity/lifecycle;
- no Off/none/minimal;
- Low/Medium/High/Extra/Max mapping;
- no Temperature on all named surfaces;
- Responses route for tool calling;
- exact tools/capabilities;
- short/long exact pricing;
- cache-write/cached-input settlement;
- production picker qualification;
- new-default behavior without migration of existing stored work;
- cross-surface control parity.

No paid calls.

---

# 8. RUNTIME-II VERIFIER / REPAIR CLOSURE

## 8.1 One canonical capability declaration contract

Current Runtime-II canonical manifest is capability-keyed. Preserve that contract.

Do not reintroduce obsolete top-level `state.read` / `state.write` keys or the legacy `requests` schema.

## 8.2 Derive artifact capability requirements from actual artifact behavior

Relevant files likely include:

- `src/utils/runtimeContract.ts`
- `src/utils/runtimeAuthority.ts`
- `src/utils/artifactCapabilities.ts`
- `src/utils/artifactChecks.ts`
- `src/utils/interactiveArtifact.ts`
- Runtime-II hidden verification path in `src/utils/hub.ts`
- Chess benchmark/canary fixtures/tests

Add a shared deterministic helper that inspects the pinned artifact revision and identifies LocAI bridge capabilities actually referenced by the artifact’s executable source.

At minimum recognize canonical current bridge usage for:

- `model.invoke`
- `state.read`
- `state.write`
- other already-enabled/current Runtime-II capabilities if the host bridge exposes them through a stable identifiable call shape.

Use conservative, explicit patterns tied to LocAI’s own bridge API. **Do not attempt to build a general JavaScript compiler/static analyzer.**

If the artifact self-test declares/exercises capabilities through an existing structured receipt, merge those requirements too.

Required capability set for verification becomes:

> benchmark/plan required capabilities  
> **UNION** actual artifact bridge capabilities detected from the pinned revision  
> **UNION** structured self-test capability requirements where available

Then compare that set to the canonical parsed manifest.

Any missing capability = deterministic verification failure before owner review.

## 8.3 Chess regression fixture

The exact failure must become a regression test:

- `chess.js` references state read/write + model invoke;
- manifest declares only model invoke;
- hidden verification must fail with explicit missing `state.read` and `state.write` reasons;
- owner review must not unlock.

Then prove a canonical manifest containing all three capabilities passes the deterministic capability-declaration gate.

Update any benchmark fixture that incorrectly asserts Chess requires only model.invoke.

## 8.4 Owner revision provenance

Owner `Revise` is not a Lead closing review.

Represent repair origin explicitly, e.g. a small union such as:

- `owner-revision`
- `lead-review-repair`
- `verifier-repair`
- existing other repair origins if required

Naming may differ, but provenance must be machine-readable and honest.

UI/worker prompt rules:

- owner revision card: `Revise artifact rN — Owner request` or equivalent;
- worker brief: `The owner requested…`;
- Lead repair: may say `Lead review requested…`;
- verifier repair: `Verification failed…`;
- never tell a worker “The Lead said…” when the text came from the owner.

## 8.5 Repair lineage

When an owner revision fails verification and a bounded automatic verifier repair is queued:

- retain one lineage from owner request → verifier failure → verifier repair;
- do not create visually indistinguishable duplicate “closing review” repairs;
- preserve the owner request as governing acceptance context;
- the automatic repair must not be considered successful if the artifact still violates actual capability-use requirements.

The capability verifier from §8.2 is the decisive guard against the Chess “remove requested state capabilities and pass anyway” failure.

## 8.6 Repair/owner accounting

Do not mix owner-requested revisions with automatic Lead-repair counts if those counts feed telemetry/Lessons Learned.

Track them distinctly enough that future Luna logic can tell:

- model failed first pass;
- verifier caught it automatically;
- owner requested a change;
- repair succeeded/failed.

## 8.7 Tests

Extend the existing Runtime-II/recovery-review suites. Required cases:

1. undeclared state capability blocks owner review;
2. canonical state declarations pass;
3. owner Revise produces owner provenance, not Lead provenance;
4. failed owner revision → verifier repair preserves lineage and label distinction;
5. automatic repair cannot pass by deleting a capability still used by artifact code;
6. existing valid Runtime-II state isolation/persistence tests remain green;
7. model.invoke host bridge behavior remains unchanged.

---

# 9. OWNER REVIEW / REJECTED JOB / LESSONS LEARNED

## 9.1 Rejected must stay visibly Rejected

Keep scheduler terminal state compatible if necessary (`status: done` is acceptable internally), but derive the visible lifecycle from `objectiveDisposition` / artifact acceptance.

At minimum show `Rejected` in:

- current job header/status chip;
- job list/history card;
- archived job representation;
- Outcome panel.

Do not present a rejected job as a generic successful Complete.

## 9.2 Reject reason model: one primary cause + contributing factors

Current rejection has one attribution selector. Replace the UX with:

- **Primary cause** — required single-select, preserving the existing model/planning/platform/source/user/unknown semantics so rankings remain interpretable;
- **Contributing factors** — optional multi-select checkboxes.

Recommended contributing vocabulary should be small and durable, e.g.:

- model/worker implementation
- planning
- LocAI platform/runtime
- verifier/verification
- repair/revision workflow
- source/input
- provider availability/transport
- cost/budget
- user abandoned
- other

Do not create dozens of one-off categories.

Only the primary model-attribution path should affect model-competence ranking unless existing Lessons Learned logic explicitly handles another category.

## 9.3 Owner note / owner learning

Add **Accept with owner note** without creating another large primary button.

Preferred review action shape:

> `Accept ▾` · `Revise` · `Reject`

Accept menu options:

- Accept
- Accept with owner note
- Accept + Lead Review

Rename the current user-facing `Accept + Final Review` to **Accept + Lead Review** if the action is actually a Lead review after owner acceptance. Internal function names can remain if changing them would create needless churn.

Owner-authored notes from:

- Accept with owner note;
- Reject;
- Revise

must be persisted with explicit owner provenance and be available to Lessons Learned / future Luna analysis.

Do not fake this by storing owner prose as if a model wrote it.

The existing quantitative `ExecutionOutcome` aggregation may remain intact. If free-text owner feedback needs a small adjacent record/store, implement the smallest durable shape that preserves:

- job/artifact/revision ID;
- owner action;
- primary cause/contributors where relevant;
- owner note;
- timestamp;
- provenance=`owner`.

Archive backup must include it through existing app-state backup behavior.

## 9.4 One-row review actions

Review controls must not wrap into a two-row button wall at normal desktop widths.

Use compact hierarchy:

- one primary Accept/split control;
- Revise secondary;
- Reject destructive/secondary;
- overflow menu at narrow widths if needed.

Avoid giant CTA arrays per the UI skill.

---

# 10. ARTIFACT REVIEW UX + ARTIFACT PACKAGE EXPORT

## 10.1 Loading truth

`ArtifactViewer.tsx` already tracks iframe load, Runtime-II handshake and first layout/size report.

Owner smoke showed a perceptible bootstrap stutter with no visible loader.

Tie loader visibility to the actual `ready` lifecycle, not merely button click timing.

Required behavior:

- if artifact is not ready and bootstrap is perceptible, show the shared/appropriate `Loading artifact…` state;
- prevent a one-frame flash for instant loads via a small delay/minimum-display strategy if needed;
- do not keep a hidden iframe visible/interactive before readiness;
- preserve reduced-motion behavior.

Add a deterministic mounted test around `data-artifact-ready` / boot state; do not use a browser smoke.

## 10.2 One sticky hierarchy

Inside Artifact mode, avoid nested sticky layers.

The Mission Control job-level header may remain the primary sticky chrome.

Within the artifact content region:

- Artifact/WBS/Timeline/Log navigation + owner-review state should read as one compact toolbar/strip;
- the owner decision card should not independently float over the artifact during scroll;
- if already viewing the Artifact tab, remove/hide redundant `Open artifact` action;
- preserve Diagnostics access without letting it dominate the canvas;
- do not redesign the entire Mission Control board.

## 10.3 Artifact package download

Add **Download artifact package** for a pinned interactive artifact revision.

Use the immutable snapshot as source of truth, not live mutable Project/workspace files.

Expected package shape:

```text
<safe-artifact-name>-r<revision>.zip
├── <artifact files exactly as pinned>
└── locai.artifact.json
```

`locai.artifact.json` should contain only non-secret metadata needed to identify the package, such as:

- artifact id;
- revision;
- title;
- entrypoint;
- file list;
- content hash/snapshot identity if available;
- builder/model identity if already recorded;
- verification state/verifier label;
- Runtime-II manifest/capability summary;
- job/project reference IDs only if appropriate for local provenance;
- exported timestamp/version.

Do not include provider API keys, hidden prompts, private model reasoning, unrelated job memory or raw diagnostics.

The repo already depends on `adm-zip`; reuse existing packaging capability if it fits the browser/server boundary cleanly. Do not add a large new packaging dependency if unnecessary.

Loose per-file downloads may remain.

## 10.4 Archive/storage non-goal

Do not implement pruning/cold storage here. Add/update documentation noting that archived Hub artifacts remain durable local app data and are included in archive backup; a retention manager is future scope.

---

# 11. GEMINI / SONNET / AGENTIC SURFACE PARITY CLEANUP

These are bounded UI/authority fixes discovered by owner smoke.

## 11.1 Gemini saved system prompts

Gemini must use the same compact saved-system-prompt interaction/presentation as the other Interact providers.

Do not render every saved prompt as a permanent stacked row with delete button.

Reuse the shared prompt/preset component or extract the smallest shared primitive necessary.

Preserve:

- General / Advice / Research / Code / Writing / Concise presets;
- saved prompt naming;
- add/save/delete behavior.

## 11.2 One exact capability authority across surfaces

Fix page-local stale control assumptions.

For the same exact model ID, Interact, Projects, Roundtable and Hub crew must agree on:

- reasoning/thinking ladder;
- Temperature availability;
- output governance wording;
- tool availability.

Specific observed regressions:

- Gemini 3.8: Projects should not independently resurrect Temperature if the exact model authority says it is not accepted/should not be sent;
- Gemini 3.8 Hub role card must show its Low/Medium/High Thinking contract instead of generic GPT-style Effort + “Thinking unavailable”;
- Sonnet 5.5 Roundtable must expose its valid lowest/no-up-front-thinking semantic state instead of omitting it. Preserve its current provider-wire mapping (`between_tools` where required); do not send unsupported disabled thinking.

Add cross-surface mounted/logic parity assertions rather than page-specific snapshots only.

## 11.3 Compare stale Gemini image option

Remove `gemini-2.5-flash-image` from the current new-generation Compare image selector.

Preserve historical rendering/metadata for old records if needed.

Do not broaden this into a Compare redesign.

## 11.4 Hide Google Files transport plumbing behind the creative intent

The current visible `Video → Image · Google Files upload` control is the wrong abstraction and leaks provider transport details.

Desired UX:

- on image models that accept a video reference, expose an **Add video reference** / ordinary source attachment affordance consistent with existing creative inputs;
- the shared Gemini file authority decides inline vs Google Files temporary egress when required by size/API shape;
- models/surfaces that do not accept video reference must not show the control;
- Google File Search store remains a completely separate hosted-RAG feature;
- do not imply every Gemini generation uploads to Google Files.

Do not rewrite the shared Gemini Files service.

## 11.5 Image-model Thinking remains model-specific

Thinking on Gemini image models is not globally wrong.

Keep it only when the exact image model profile verifies a ladder.

Example already frozen from v6.7:

- `gemini-3.1-flash-lite-image`: only its verified model-specific choices.

Switching models must update/hide controls from exact capability authority; do not reuse one global image-thinking menu.

## 11.6 Omni estimate placement + explanation

Move Omni preflight/cost state to the transaction area adjacent to or beneath **Generate video**, not among creative configuration fields.

Rewrite Tips around use case first:

- **Veo:** traditional long-running video generation with explicit duration/resolution/reference constraints;
- **Omni:** conversational video generation/editing where a result can be continued/edited through interaction lineage;
- local/Gallery source bytes remain canonical;
- existing video input may temporarily egress through Google Files when the request size/API shape requires it;
- text/image-only Omni requests do not inherently require a Files API upload;
- other Gemini multimodal workflows may also use the same shared file transport;
- 720p official conversion supports preflight; other resolutions may remain Unknown and settle from returned usage.

Do not oversell unsupported persistence semantics.

## 11.7 Agentic Behavior pane overflow

Fix unbound explanatory text/overflow in the Interact Agentic Behavior rail.

Use wrapping/min-width/scroll rules from the UI skill; do not shrink text to unreadable sizes.

## 11.8 Tool-budget exhaustion should synthesize if possible

Owner Gemini smoke proved tool execution itself works, but a repo-knowledge query exhausted the tool-round ceiling and ended with no useful final synthesis.

Desired behavior:

- when LocAI knows no more tool rounds may begin, give the model one **non-tool final synthesis opportunity** using already-returned evidence if the provider/request architecture supports doing so without violating the dollar ceiling;
- disable tools for that terminal synthesis hop;
- label the UI that the tool budget was reached and the answer uses evidence already gathered;
- if no safe synthesis call can fit under the remaining spend ceiling, stop honestly as today.

This is not permission to exceed the configured round or dollar ceiling.

Add a deterministic mock turn proving the terminal synthesis request carries no tools.

---

# 12. INTERACT NAVIGATION REDESIGN — PRESERVE BEHAVIOR, FIX THE VISUAL MODEL

This is a focused UI cleanup. Cloud-Sol: **do not redesign from scratch.** Use existing Generate/Projects navigation geometry and the current LocAI design guides as precedent.

## 12.1 Preserve these behaviors

Keep:

- provider parent rows and provider accent identity;
- only-one-provider-open accordion behavior;
- one-click provider navigation/remembered child behavior;
- durable conversations;
- New Chat creation;
- current-conversation picker/slideout;
- conversation rename/archive/delete functionality;
- provider-specific current chat route;
- existing local conversation store and migration behavior.

Do not replace `conversationStore`.

## 12.2 Provider count badge semantics

The provider badge means exactly:

> **number of meaningful active, non-archived conversations for this provider**

Use the **same semantic filtering rule** as the conversation children.

Exclude placeholder empty conversations such as untouched:

- `New chat`
- `Chat`
- `Code`

when they contain no messages/work and exist only as seeded placeholders.

Count across that provider’s conversation surfaces (Chat/Coding where applicable) only when they are genuine active conversations.

Do not use saved prompts, page count, model count, unread state or raw store rows.

Add unit tests for count behavior.

## 12.3 Provider rows should match other spaces

Provider parent row appearance must use the same current LocAI sidebar language as Generate/other spaces:

- same overall row height/density;
- same plate/background hierarchy;
- same border radius;
- same active/expanded treatment;
- same provider accent use;
- same typography scale;
- same dark/light behavior;
- no bespoke oversized Interact parent cards.

Reuse existing classes/tokens rather than duplicating them in a new Interact-only stylesheet where practical.

## 12.4 Conversation children should look like actual nav children

Current child conversation row should become a proper child navigation tab:

- one visual level beneath provider;
- compact height comparable to ordinary child nav rows;
- selected/active treatment from existing navigation conventions;
- title remains visible on the child tab at all times;
- ellipsis only when necessary, with full title reachable by tooltip/picker;
- provider accent may be inherited subtly, not as another giant provider card;
- New Chat slideout/picker behavior remains accessible.

Do not make the child look like an editable form control until the user explicitly chooses Rename.

## 12.5 Move conversation actions/identity into the Interact header row

The active chat title and its chat-level options belong in the Interact page header row.

Header should present, compactly:

- active conversation title;
- provider/model context already appropriate for the page;
- rename/edit title action;
- archive action;
- delete action where currently allowed;
- any existing chat-specific action that genuinely applies to the current conversation.

Do not duplicate the same action icons beside the selected child nav row **and** in the header.

The sidebar child keeps the title for orientation; the header owns active-conversation management.

Preserve accessibility labels and keyboard reachability.

## 12.6 Keep the conversation picker/slideout

The user likes the slideout/picker behavior.

Retain a compact affordance on/near the selected child tab to:

- switch to another active conversation;
- reveal archived conversations if that behavior currently exists;
- create New Chat.

The popup/list should align visually with current LocAI popovers and must not permanently expand the sidebar into a form stack.

## 12.7 Remove the Interact header/canvas seam

The visible horizontal seam between the provider/header band and the chat canvas should disappear.

Use the same continuous field/background composition used by other studio spaces.

Do not simply hide the seam by painting a mismatched opaque rectangle. Inspect the responsible border/background/margin layer and remove the redundant divider while preserving deliberate section hierarchy.

Validate in both light and dark theme through deterministic/class-based tests where practical; owner will perform visual smoke.

## 12.8 Responsive/overflow behavior

At normal desktop width:

- provider labels do not wrap;
- conversation title truncates gracefully;
- count badge stays legible;
- action controls remain reachable;
- sidebar width does not jump when the picker opens.

At narrow widths, prefer an overflow menu rather than stacking a row of tiny icons.

## 12.9 UI acceptance tests

Add mounted/component assertions for:

- badge count semantics;
- selected conversation child title present;
- New Chat still creates/switches correctly;
- rename/archive/delete remain reachable from the header;
- sidebar child no longer duplicates management controls;
- provider/child active state remains correct after provider switch;
- conversation picker closes on selection/Escape as today.

Do not use screenshot pixel tests.

---

# 13. PHASE ORDER / CHECKPOINTS

Use this order unless a compile dependency requires a tiny local adjustment.

## Phase A — baseline + v6.7.1 version scaffold

- stable tree;
- baseline commit;
- bump source/package/app version to `6.7.1` only where current version authority requires it;
- create this plan in `docs/build-contract/`;
- create/update stable `RESUME.md` outside transient output.

Do not package yet.

## Phase B — P0 billing / usage / ceiling integrity

Implement §5 first.

Run only affected pricing/provider-wire/Hub-budget tests + typecheck of touched code.

Commit.

## Phase C — caching/token optimization substrate

Implement §6, reusing provider-specific existing behavior.

Run focused sender/request-shape/cache accounting tests.

Commit.

## Phase D — GPT-6.1 Sol exact integration

Implement §7 from the frozen §4 facts.

No provider research.

Run exact-model, pricing, tool, picker and surface-parity tests.

Commit.

## Phase E — Runtime-II verifier + repair provenance

Implement §8 and the required Chess regression fixtures.

Do not run a real Chess/provider smoke.

Commit.

## Phase F — owner decision/rejected/artifact review/export

Implement §§9–10.

Run recovery-review, artifact-runtime and mounted Hub tests.

Commit.

## Phase G — Gemini/Sonnet parity cleanup

Implement §11 only.

Run the affected surface-parity/Gemini/Sonnet mounted tests.

Commit.

## Phase H — Interact navigation

Implement §12.

Use current source components/design guides. Do not branch into unrelated visual work.

Run conversation-store/nav mounted tests and typecheck.

Commit.

## Phase I — full deterministic closure + docs/package

Only after all targeted tests are green:

1. `npx tsc -b --pretty false` (or repo-equivalent typecheck)
2. one complete `npm test`
3. one production build (`npm run build`)

Do **not** run paid provider calls or owner browser smokes.

If the repo’s release gate requires deterministic Bench claims for the touched systems, run only the smallest existing profile that honestly covers these changes. Do not recreate the multi-hour v6.7 qualification marathon or invent new frozen claims merely for ceremony.

Update docs/releases, then package from the exact final tested tree.

---

# 14. TEST MATRIX — BOUNDED, NOT REDUNDANT

Use existing suites where possible.

## 14.1 Pricing / billing

Likely existing suites to extend:

- `tests/provider-wire/openai-settlement.ts`
- `tests/pricing/canonical-registry.ts`
- `tests/pricing/frontier-pricing.ts`
- `tests/pricing/published-pricing.tsx`
- Hub execution/budget/preflight suites

Required proof:

- cache-write parsing + pricing;
- cache-read/fresh split;
- long-context boundary;
- GPT-6.1 exact rates;
- unknown billable dimension honesty;
- conservative hard ceiling;
- no fake zero Resume estimate.

## 14.2 GPT-6.1 contract/parity

Likely suites:

- `tests/exact-models/frontier-contracts.ts`
- `tests/surface-parity/exact-contract-parity.ts`
- new minimal GPT-6.1 exact-model test if necessary

Required proof:

- no Off/none/minimal;
- no Temperature;
- Responses tool path;
- tool capability set;
- default/new-selection behavior;
- old stored GPT-6 Sol history preserved.

## 14.3 Runtime-II / repair

Likely suites:

- `tests/artifact-runtime/runtime-ii-reissue.ts`
- `tests/artifact-runtime/runtime-ii-live-wiring.tsx`
- `tests/artifact-runtime/website-preview.tsx`
- `tests/benchmark-canaries/chess-owner-path.ts`
- `tests/benchmark-canaries/runtime-verifier-truth.tsx`
- `tests/recovery-review/owner-decision.tsx`
- `tests/recovery-review/closing-review.ts`
- `tests/artifact-contracts/repair-bookkeeping.ts`

Required proof:

- artifact source uses state → missing manifest state fails;
- correct manifest passes;
- owner revision provenance distinct;
- verifier repair lineage distinct;
- deleting an actually-used capability cannot “repair” the artifact into green.

## 14.4 Owner decision/artifact UX

Mounted tests should prove:

- rejected display state;
- primary + contributing reasons persist;
- owner note persists with owner provenance;
- Accept menu one-row behavior at component level;
- Artifact loader readiness state;
- Download artifact package contains pinned files + metadata and excludes secrets.

## 14.5 Gemini/Sonnet parity

Extend current:

- `tests/surface-parity/...`
- Gemini mounted rail tests
- Sonnet exact contract tests
- Compare model lifecycle tests

Do not re-prove Gemini transport generally.

## 14.6 Interact nav

Focused tests only:

- meaningful active count;
- placeholder excluded;
- archived excluded;
- conversation title child remains;
- New Chat/picker behavior intact;
- header actions operate on selected conversation;
- provider switch restores correct current child.

---

# 15. DOCS / RELEASE NOTES / VERSION

Update existing master docs in place. Do not create a forest of new one-off docs.

At minimum inspect/update the current equivalents of:

- `LocAI_START_HERE`
- `LocAI_HISTORY`
- `LocAI_CODEMAP`
- `BUILD_STATE`
- in-app `src/pages/Releases.tsx`
- current versioned changelog/owner-smoke document if the repo convention requires one
- model/pricing provenance records affected by GPT-6.1 Sol

Documentation must explicitly mention:

- GPT-6.1 Sol exact integration and new-default policy;
- billing/cache-write correction;
- caching optimization rule;
- Runtime-II capability verification closure;
- owner revision/rejection provenance;
- artifact package export;
- Interact nav cleanup;
- remaining owner-smoke responsibilities;
- Fast/Flex/Batch recorded but not exposed;
- Luna name is architectural/product language only; Decisions API remains future work.

Archive only genuinely superseded versioned docs according to the existing repo convention. Do not mass-move useful current reference material.

---

# 16. PACKAGE / DELIVERY

From the exact tree that passed the final deterministic suite:

1. build fresh `dist/`;
2. use the repo’s gated/canonical release packaging path;
3. package as `LocAI-studio_v6_7_1.zip`;
4. inner folder must be `LocAI-studio_v6.7.1/`;
5. exclude at least:
   - `.git`
   - `node_modules`
   - `.locai`
   - temporary workspaces/caches
   - private runtime credentials
   - unrelated provisional zips
6. recompute tree candidate identity and ZIP candidate identity with the repo’s own canonical helper after dependencies are available;
7. require exact fingerprint match;
8. report:
   - final commit;
   - ZIP SHA-256;
   - normalized candidate file count + fingerprint;
   - total shipped files;
   - `dist/` count;
   - deterministic test/typecheck/build result;
   - any owner-live-smoke items still intentionally pending.

Do not hand back an unqualified/provisional archive while claiming release completion.

---

# 17. OWNER LIVE SMOKE — DOCUMENT FOR HANDOFF, DO NOT RUN

The builder should provide a short owner smoke list. Keep it lean because deterministic coverage should already prove the plumbing.

Suggested owner smoke targets:

1. GPT-6.1 Sol appears as the new GPT default on new Interact work; no Off reasoning; no Temperature; tools still work.
2. Existing saved GPT-6 Sol conversation remains GPT-6 Sol after reload.
3. One cheap GPT-6.1 tool turn: cost receipt shows cached/fresh/cache-write detail when provider returns it.
4. Hub dry/cheap job: estimate/ceiling/headroom never shows fake zero; vendor-console comparison captured once.
5. Fresh Chess Runtime-II canary only **after** deterministic verifier fix: bad manifest must be caught before owner review; corrected artifact should persist state and invoke Grok.
6. Owner Revise labels itself owner revision; verifier repair labels itself verifier repair.
7. Reject job shows Rejected in history/archive and owner note remains retrievable.
8. Download artifact package opens as a coherent ZIP with pinned files + `locai.artifact.json`.
9. Interact nav: counts make sense, child chat title remains, actions live in header, no obvious seam in light/dark.
10. Gemini/Sonnet parity spot-checks only; do not re-smoke all Gemini provider functionality.

---

# 18. RELEASE ACCEPTANCE CHECKLIST

The release is not complete until all of the following are true:

### Cost / cache

- [ ] OpenAI cache-write tokens are captured separately.
- [ ] GPT-6.1 Sol exact pricing includes fresh/cache-read/cache-write/output + long-context modes.
- [ ] Hub ceiling reservation is conservative and fail-closed for unbounded/unknown metered requests.
- [ ] `Resume` never claims `$0.00` for model-backed unknown-cost work.
- [ ] spend confidence distinguishes provider-dollar actual vs provider-usage-derived vs estimate vs unknown.
- [ ] stable cache-friendly prompt/tool ordering is implemented where semantically safe.
- [ ] cache telemetry/savings are observable without a new giant dashboard.
- [ ] Fast/Flex/Batch remain non-user-facing.

### GPT-6.1 Sol

- [ ] exact contract added.
- [ ] new GPT default for new work.
- [ ] existing stored GPT model choices unchanged.
- [ ] Low/Medium/High/Extra/Max only.
- [ ] no Off/none/minimal.
- [ ] no Temperature/top-p/logprob controls sent.
- [ ] Responses path for tool calling.
- [ ] hosted-tool capabilities recorded through shared authority.
- [ ] exact price visible in all existing consumers.
- [ ] discovery lifecycle marks it integrated only because qualification authorities now exist.

### Runtime-II / review

- [ ] undeclared used capability fails verification before owner review.
- [ ] Chess regression covers state.read/state.write/model.invoke mismatch.
- [ ] owner revision provenance is not Lead provenance.
- [ ] verifier repair provenance is distinct.
- [ ] repair cannot pass by removing a still-used capability.
- [ ] Rejected remains visibly Rejected.
- [ ] reject UX has primary cause + contributing factors.
- [ ] owner feedback is durable and provenance-labeled.
- [ ] review controls fit one row / compact overflow.
- [ ] artifact loader responds to real readiness.
- [ ] redundant Artifact controls/stickiness reduced.
- [ ] artifact package download exists.

### Gemini/Sonnet parity

- [ ] Gemini saved prompts use compact shared UI.
- [ ] Projects/Interact/Hub/Roundtable consume the same exact control authority.
- [ ] Compare no longer offers Gemini 2.5 Flash Image for new generation.
- [ ] Gemini video reference no longer exposes Google Files transport as the user task.
- [ ] image Thinking remains exact-model driven.
- [ ] Omni preflight placement corrected.
- [ ] Omni vs Veo / file-egress explanation is clear.
- [ ] Agentic Behavior text wraps/contains correctly.
- [ ] tool-round exhaustion can synthesize with tools disabled when budget permits.

### Interact navigation

- [ ] provider badge means meaningful active conversations only.
- [ ] provider rows visually match other LocAI studio nav.
- [ ] conversation child rows read as nav children.
- [ ] chat title remains on child row.
- [ ] active conversation title/actions are in header.
- [ ] no duplicate action hierarchy in the sidebar.
- [ ] New Chat picker/slideout preserved.
- [ ] header/canvas seam removed.
- [ ] light/dark and narrow-width behavior remain usable.

### Closure

- [ ] targeted tests green.
- [ ] typecheck green.
- [ ] one full deterministic `npm test` green.
- [ ] production build green.
- [ ] docs/release notes updated.
- [ ] version `6.7.1` everywhere authoritative.
- [ ] clean ZIP packaged from exact tested tree.
- [ ] candidate tree/ZIP fingerprints match.

---

# 19. FINAL IMPLEMENTATION REMINDERS TO CLOUD-SOL

- **Do not research what is already frozen in this plan.**
- **Do not run paid tests.**
- **Do not run browser smokes.**
- **Do not silently defer scope.**
- **Do not rewrite v6.7 systems that already work.**
- Prefer one shared authority over another page-local rule.
- Unknown remains Unknown; estimated remains estimated; rejected remains Rejected.
- A visible control is a promise — do not expose one unless the selected exact model/surface can honor it.
- Caching is a spend optimization: preserve stable prefixes and tool order wherever semantics allow it.
- A hard ceiling is a safety contract: if LocAI cannot prove a request is bounded, fail closed rather than undercount.
- Generated workers are allowed to make mistakes; the verifier is not allowed to bless obvious contract mismatches.
- Owner feedback is not Lead feedback. Provenance is product behavior.
- For UI work, current LocAI patterns + `LOCAI_UI_UX_SKILL.md` + `LOCAI_DESIGN_SYSTEM.md` are the guide; do not invent a new design language.
- Keep the work tree stable and resumable after every phase.

