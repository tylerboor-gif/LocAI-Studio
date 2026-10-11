# LocAI v6.7.0 — FINALIZATION / CORRECTIVE CLOSURE BUILD PLAN
## One bounded sweep from the NOT_PROMOTED checkpoint to a qualified, promoted, package-ready v6.7.0

**Date frozen:** 2026-09-30  
**Target release:** `6.7.0` — **do not bump to 6.7.1**  
**Implementation mode:** isolated cloud engineering against the supplied checkpoint  
**Starting archive:** `LocAI-studio_v6_7_0_NOT_PROMOTED_checkpoint.zip`  
**Starting archive SHA-256:** `9c8e18ed459c601dc04a51a5106ef388d71a55aa4326d1cd1f803bb619809277`  
**Starting package version:** `6.7.0`  
**Starting archive entries:** `1,255`  
**Starting normalized candidate identity reported by the checkpoint:** `1,132` normalized source files · `a8bc414bb0666782a140ed1baaa36951f67548ea0b2ecb96028fecd67d130ffd`  
**Checkpoint state:** NOT PROMOTED / QUALIFICATION PENDING  
**Primary frozen contract:** `LocAI_v6_7_GEMINI_FRONTIER_DISCOVERY_SELF_BUILD_RELIABILITY_CLOSURE_PLAN_2026-09-29.md`  
**Existing contract amendments:** preserve `docs/build-contract/V6_7_ERRATA_1.md` and `docs/build-contract/V6_7_ERRATA_2.md`  
**This document:** final corrective addendum and implementation plan. Add it to `docs/build-contract/` and use it as the **last** Bench addendum.

---

# 0. PURPOSE

The v6.7 checkpoint contains substantial good work and must **not** be reimplemented.

The remaining job is a focused corrective pass over issues found by:

1. source audit of the NOT_PROMOTED checkpoint;
2. owner visual reconnaissance;
3. the existing Test Bench history;
4. mid-build decisions already approved while v6.7 was being implemented.

This is intended to be a **short closure build**, not another provider-modernization project.

The release is complete only when:

- the model-discovery lifecycle has one truth;
- raw provider availability cannot leak unqualified models into production pickers;
- Gemini Hub continuation preserves the exact local stateless provider envelope when a Hub task actually continues;
- generic Gemini video/PDF inputs cannot be recognized by the router and then silently disappear from the wire;
- pricing never falls through to a neighboring frontier model;
- Gemini UI regressions are repaired;
- current Gemini generative lifecycle/pricing is presented honestly;
- LocAI-controlled file tools remain available to Gemini where the surface/model allows them, without requiring Google File Search;
- targeted tests pass;
- one final complete deterministic suite passes;
- one real Full Release Bench run passes **with `--promote`**;
- the exact promoted tree is packaged and fingerprint-matched.

Do **not** add new feature families.

---

# 1. EXECUTION DISCIPLINE — READ BEFORE TOUCHING CODE

## 1.1 Start only from the supplied checkpoint

Do not rebase onto v6.6.6.9 and do not reconstruct Clod's work.

Unpack the supplied NOT_PROMOTED archive into a stable cloud workspace. Establish a local git checkpoint before edits so the exact starting tree is recoverable.

Confirm before editing:

- archive SHA matches the value above;
- `package.json` says `6.7.0`;
- there is no `.git`, `node_modules` or `.locai` shipped in the archive;
- there is no promoted `v6.7.0-qualification.json` release manifest in the checkpoint.

## 1.2 No paid/provider validation

The builder must make **zero paid provider calls**.

Do not call Google, Anthropic, OpenAI, xAI or any other inference API to make a test pass.

Use only:

- fixtures;
- mocked/fake fetch;
- deterministic request-shape tests;
- mounted component tests;
- typecheck;
- build;
- Test Bench.

Owner live smokes remain owner work after delivery.

## 1.3 No browser / visual expedition

Do not run a cloud browser, local browser or computer-use smoke for this build.

The owner has already performed visual reconnaissance and will perform the final visual/live smoke.

For UI work, consult the ChatGPT Project files:

- `LOCAI_UI_UX_SKILL.md`
- `LOCAI_DESIGN_SYSTEM.md`

Treat them as **living fallback guidance, not immutable contracts**. Current implementation reality and this build plan outrank them. Preserve LocAI's current visual language where this plan requests repair; do not redesign unrelated surfaces.

Do not request or depend on reference screenshots.

## 1.4 Do not research already-frozen provider facts

The provider facts needed for this closure are frozen in §3 below from first-party Google documentation as of 2026-09-30 and the already-qualified Sonnet 5.5 contract.

Do not spend turns browsing provider docs unless the source code reveals a direct contradiction that blocks implementation.

If an official first-party source materially contradicts §3, stop and report the exact contradiction. Do not silently redesign the contract.

## 1.5 Do not broaden scope

Explicitly **do not implement** in this closure:

- Gemini Computer Use;
- Gemini Live;
- TTS;
- Lyria;
- Deep Research / Antigravity;
- Remote MCP expansion;
- new GPT-6.1 Sol integration;
- broader Provider Ops;
- Roundtable file-policy redesign;
- Artifact Runtime II feature expansion;
- universal composer / Jev / Decisions API;
- v6.8 onboarding;
- v6.9 visual work.

`gpt-6.1-sol` is a useful real-world **discovery fixture** only. Do not manually integrate it here.

## 1.6 Preserve the work that is already good

Do not rewrite these systems unless a listed corrective requires a surgical change:

- `geminiTransport.ts` resolver architecture;
- generalized Interactions engine/SSE parser;
- `store:false` local continuation envelope architecture;
- current Projects Gemini sender/context integration;
- current Roundtable Gemini sender/context integration;
- Gemini image / Omni / Veo modernization except the lifecycle/UI fixes listed here;
- shared Gemini Files authority except serializer completion and explanatory UI;
- Sonnet 5.5 exact contract and durable effort-lock work;
- Runtime-II Phase-H verifier diagnostics/repair evidence work;
- Hub action reachability tests already proven;
- UI / UX Design Self-Build crew role;
- New Models fresh-vs-backlog acknowledgment behavior.

---

# 2. SOURCE-GROUNDED STARTING FINDINGS

These are the actual checkpoint defects to close.

## 2.1 Legacy Model Sweep is still a second discovery truth

**File:** `src/components/ModelSweepPanel.tsx`

It still labels itself `ModelSweepPanel (v6.0)` and independently:

- calls provider fetchers;
- compares their **curated** lists to fallback arrays;
- reports "all known" based on that independent diff.

This bypasses the canonical `modelDiscovery` lifecycle.

Concrete failure mode:

- `fetchOpenAIModels()` records the raw provider catalog through `recordRawCatalog(...)`;
- `curateModels()` uses a hard-coded `CHAT_ORDER`;
- an unknown current model such as `gpt-6.1-sol` may therefore be recorded correctly as New by `modelDiscovery`;
- the legacy Model Sweep can still receive the curated list and independently say all known.

The owner already proved the top-bar New Models lifecycle correctly detected `gpt-6.1-sol` and moved it from fresh discovery to previously viewed / awaiting qualification. Preserve that behavior.

### Required fix

Make Account-board Model Sweep a **view/controller over the canonical discovery lifecycle**, not a second diff system.

A provider sweep may still trigger the existing free catalog fetchers. After fetch:

- canonical raw discovery records are authoritative;
- provider lookup failure remains visible;
- the view reports provider lookup status + canonical lifecycle summary;
- never infer "all known" by diffing curated picker arrays against fallback arrays.

Do not create another store.

Do not rewrite `NewModelsIndicator`.

## 2.2 Live-only provider IDs can still become production-selectable

**Primary files:**

- `src/utils/hubRoster.ts`
- `src/App.tsx`
- provider catalog consumers / collaboration catalog assembly
- relevant model-picker helpers

`registerLiveModels()` currently places raw live IDs into `modelRoster()` with the source's `status: 'selectable'`.

`staticHubRoster()` then accepts anything that is:

- on the Hub surface; and
- `status === 'selectable'`.

This means a model can be:

> New / Unqualified in `modelDiscovery`

and simultaneously:

> selectable in Hub or another production picker.

That violates the core v6.7 rule:

> **provider availability ≠ LocAI support**

### Required fix

Introduce one production-selectability decision that requires, at minimum:

1. lifecycle is production-eligible for that surface;
2. the exact model has a curated support profile / exact contract as appropriate;
3. pricing authority is resolved for remote metered models, or explicitly `not-metered`;
4. the model is explicitly eligible for the requested surface;
5. the model is not retired/shutdown;
6. a live-only raw provider listing alone never satisfies this gate.

Use that gate everywhere model lists become **production selectors**:

- Interact;
- Projects;
- Roundtable;
- Compare;
- Hub/Squad;
- Generate where applicable.

Raw live catalogs still feed discovery.

Do not remove raw catalog collection.

### Required test correction

Delete/rewrite any test whose intended behavior is:

> a live-only unknown model automatically joins the Hub selectable roster.

Replace it with:

> a live-only unknown model is discoverable but not production-selectable until the curated qualification state is installed.

Use a synthetic future ID and `gpt-6.1-sol`-like fixture. No paid call and no manual GPT-6.1 integration.

## 2.3 Surface lifecycle filtering is incomplete, especially Gemini

The owner visually found stale/irrelevant IDs in the Gemini Chat picker and stale Preview image entries in Generate.

Do not purge a model merely because its name contains `preview`.

Use exact lifecycle + surface eligibility.

### Chat / collaboration rules

- Current qualified text models may remain.
- `gemini-3.1-pro-preview` is a legitimate current preview model and may remain when its curated profile says Chat is supported.
- `gemini-2.5-pro` and `gemini-2.5-flash` are still served to existing users with no current shutdown date. If retained, label them as previous/legacy and never default them; do not classify them as shutdown merely because they are 2.5.
- `gemini-omni-flash-preview` must not appear as a normal Chat model. It is shutdown 2026-09-30 and belongs only in historical metadata.
- dedicated transcription/realtime models do not belong in ordinary Chat unless LocAI has an explicit chat support profile for that exact ID.
- Computer Use-specific Gemini preview IDs do not belong in ordinary Chat in this release; Gemini Computer Use is deferred.
- rolling `*-latest` aliases may remain only if LocAI intentionally curates them as dynamic aliases. They must be clearly labeled dynamic and exact pricing/config must remain Unknown unless the served model is known.

### Generate / image rules

Normal new-generation image picker should contain the current exact models:

- `gemini-3.1-flash-lite-image` — Nano Banana 2 Lite
- `gemini-3.1-flash-image` — Nano Banana 2
- `gemini-3-pro-image` — Nano Banana Pro

Remove from new-generation pickers:

- `gemini-3.1-flash-image-preview` — shut down 2026-06-25;
- `gemini-3-pro-image-preview` — shut down 2026-06-25;
- `nano-banana-pro-preview` unless LocAI possesses an explicit first-party exact alias contract. Do not guess-map a marketing nickname to a GA model.

`gemini-2.5-flash-image` shuts down 2026-10-02. For this release, remove it from the normal new-generation picker now and retain only enough metadata for historical records / explanation.

### Omni

Normal Omni picker remains:

- `gemini-omni-1.1-flash`

`gemini-omni-flash-preview` is history-only after 2026-09-30.

### Veo

Do **not** remove current Veo 3.1 models merely because their IDs contain `preview`.

The current valid Gemini API IDs remain:

- `veo-3.1-generate-preview`
- `veo-3.1-fast-generate-preview`
- `veo-3.1-lite-generate-preview`

They have no current announced shutdown date in the frozen provider facts.

## 2.4 Hub Gemini continuation is incorrectly forced one-shot

**File:** `src/utils/hub.ts`

Current code sends:

```ts
identity: {
  conversationKey: `hub:${job.id}:${role.id}:${task?.id ?? traceKind}`,
  singleShot: true,
}
```

even when a truncated task is resumed with earlier assistant output plus:

> Continue from the cutoff...

That is a continuing conversation.

This contradicts the v6.7 stateless continuation envelope contract.

### Required fix

Do not decide continuation by surface name.

Use semantic history:

- a truly independent one-shot Hub request may remain one-shot;
- a Hub task with preserved assistant history is a continuation;
- a continuation must use the same stable `job · role · task` conversation identity and preserve/replay the exact Gemini provider envelope required by the local-stateless contract.

Concrete implementation direction:

- keep `conversationKey = hub:${job}:${role}:${task}`;
- stop hardcoding `singleShot:true` for resumable Gemini worker tasks;
- provide stable local turn IDs for the Gemini Hub task/attempt using existing task/attempt identities where possible;
- persist the first Gemini turn's exact envelope;
- on Resume/continuation, pass the prior turn identity so `planReplay(...)` can replay exact signed steps rather than relying only on the textual retained tail;
- a one-shot planning/review request with no later continuation may remain one-shot.

Update the stale `TurnIdentity` comment that currently lists Hub workers among inherently one-shot callers.

### Deterministic proof

Add/update a Hub Gemini continuation test that:

1. runs a first synthetic Gemini Hub worker turn;
2. stores signed provider/tool/thought envelope data;
3. simulates truncation/resume;
4. proves the resumed request replays the exact provider steps;
5. proves a genuine independent one-shot Hub request still stores nothing.

Do not make a Google call.

## 2.5 Generic Gemini video/PDF recognition can outrun serialization

**Files:**

- `src/utils/geminiContent.ts`
- `src/utils/geminiTurn.ts`
- shared Gemini sender/content helpers

The router can recognize video/document needs, but the generic semantic-content layer currently centers on text/image/audio. Video/PDF can therefore be identified as required capabilities and then be omitted from the generic request body.

### Required fix

Extend the shared semantic content authority so a supported:

- video input;
- PDF/document input;

actually reaches the selected wire.

Use the existing shared Gemini Files authority:

- inline when allowed and chosen by LocAI policy;
- Files API URI when required/selected;
- explicit external URI only when the caller supplied a supported URI.

Do not make page-specific video/PDF serializers.

Do not force all files into Google Files.

Provider limits remain separate from LocAI's routing preference; see §3.4.

## 2.6 Unknown frontier models can still inherit a neighboring price in legacy consumers

**File:** `src/utils/pricing.ts`

`fromTable()` still supports longest-prefix fallthrough. Some legacy callers can therefore price an unknown frontier ID using an older sibling row.

That conflicts with the exact pricing authority already used by discovery and settlement.

### Required fix

For live/current model selection, preflight, composer estimators, telemetry and Published Pricing:

> exact unknown model ID = Unknown

unless:

- there is an explicit, curated alias contract; or
- the exact pricing authority deliberately resolves it.

Do not infer the price of a new frontier model by ID prefix.

Preserve historical/provider-specific prefix logic only where an explicitly documented legacy contract genuinely requires it; do not let it answer the general "what does this exact model cost?" path.

Add an assertion for a future Claude/Gemini ID that resembles a known family but returns Unknown.

---

# 3. FROZEN PROVIDER FACTS FOR THIS CORRECTIVE

These values are first-party Google facts frozen on 2026-09-30. Do not re-research them during implementation unless source behavior materially contradicts them.

## 3.1 Gemini 3.8 Flash

Model: `gemini-3.8-flash`

Current model facts:

- stable / GA;
- input: Text, Image, Video, Audio, PDF;
- output: Text;
- input context: 1,048,576;
- output limit: 65,536;
- thinking: low / medium / high;
- `minimal` invalid;
- Code Execution supported;
- File Search supported;
- Function Calling supported;
- Search Grounding supported;
- Structured Outputs supported;
- URL Context supported;
- Computer Use supported by Google in Preview — **LocAI integration deferred from this release**.

Standard paid pricing through 2026-12-31:

- input: **$0.75 / MTok**
- output including thinking: **$3.75 / MTok**
- cached input: **$0.075 / MTok**
- cache storage: **$0.50 / MTok-hour**

Starting 2027-01-01:

- input: **$1.50 / MTok**
- output: **$7.50 / MTok**
- cached input: **$0.15 / MTok**
- cache storage: **$1.00 / MTok-hour**

Google Search on paid Gemini 3.x:

- first **5,000 search requests/month shared across Gemini 3.x** are free;
- then **$14 / 1,000 search requests**;
- one model request may perform more than one search query.

Do not hardcode a remaining-quota assumption because LocAI cannot see the account's remaining allowance.

## 3.2 Current Gemini image models

### `gemini-3.1-flash-image` — Nano Banana 2

Standard:

- input: **$0.50 / MTok**
- text/thinking output: **$3.00 / MTok**
- image output: **$60 / MTok**
- 0.5K image: **$0.045**
- 1K image: **$0.067**
- 2K image: **$0.101**
- 4K image: **$0.151**

Current capabilities relevant to LocAI include image generation/editing, Search/Image Search grounding, and video/PDF input.

### `gemini-3.1-flash-lite-image` — Nano Banana 2 Lite

Standard:

- input: **$0.25 / MTok** for text/image/video
- text/thinking output: **$1.50 / MTok**
- image output: **$30 / MTok**
- 1K image: **$0.0336**

Current supported thinking ladder:

- `minimal`
- `high`

Do not show 2K/4K choices for this exact model.

### `gemini-3-pro-image` — Nano Banana Pro

Standard:

- text/image input: **$2.00 / MTok**
- image input equivalence: about **$0.0011 / input image**
- text/thinking output: **$12.00 / MTok**
- image output: **$120 / MTok**
- 1K/2K image: **$0.134**
- 4K image: **$0.24**

### Historical preview rows

`gemini-3.1-flash-image-preview` and `gemini-3-pro-image-preview` shut down 2026-06-25.

Historical published guide values were approximately:

- Flash Image Preview: **$0.25 / MTok text input; about $0.067/image output**
- Pro Image Preview: **$2 / MTok text input; about $0.134/image output**

Do not present those shutdown IDs as current "Unknown price" models. Either:

- filter them from current Published Pricing; or
- show them in an explicitly Historical/Retired presentation with lifecycle context.

Do not invent an exact rate for `nano-banana-pro-preview` unless LocAI has a first-party exact-ID/alias authority for that string.

### `gemini-2.5-flash-image`

- deprecated;
- shutdown date: **2026-10-02**;
- standard input: **$0.30 / MTok**
- output: **$0.039 / image**

Remove it from normal new-generation selection in this finalization; retain historical compatibility metadata.

## 3.3 Omni and Veo

### `gemini-omni-1.1-flash`

Standard:

- input text/image/video/audio: **$1.50 / MTok**
- text output: **$9.00 / MTok**
- video output: **$17.50 / MTok**
- Google-published 720p conversion: **5,792 output tokens/sec**, approximately **$0.10/sec**

No official conversion is frozen here for 360p / 1080p / 4K. Actual cost settles from returned tokens; preflight remains Unknown where it cannot be bounded.

`gemini-omni-flash-preview` shuts down 2026-09-30 and is historical-only.

### Veo 3.1

Current Gemini API IDs are Preview and remain current:

- `veo-3.1-generate-preview`
- `veo-3.1-fast-generate-preview`
- `veo-3.1-lite-generate-preview`

Current paid per-second rates:

| Model | 720p | 1080p | 4K |
|---|---:|---:|---:|
| Veo 3.1 Standard | $0.40 | $0.40 | $0.60 |
| Veo 3.1 Fast | $0.10 | $0.12 | $0.30 |
| Veo 3.1 Lite | $0.05 | $0.08 | unsupported |

Preserve existing 4/6/8-second validation and 8-second constraints for high resolution/reference workflows.

## 3.4 Gemini file input

Google provider capability limits:

- inline data: **100 MB per request/payload**
- inline PDF: **50 MB**
- File API: **2 GB per file**
- File API storage: **20 GB per project**
- standard File API upload retention: **48 hours**

LocAI's existing **20 MB inline preference** is a product routing threshold, not the Google provider limit.

Keep those two facts separate.

## 3.5 Google File Search vs LocAI file tools

These are different features.

**Google File Search**
- provider-hosted RAG over Google File Search stores;
- current pricing: File Search itself is free to call, embeddings **$0.15 / MTok**, retrieved-document tokens billed at ordinary model input rates;
- requires provider-side File Search store configuration.

**LocAI-controlled file access**
- Project / Roundtable / Hub file functions controlled by LocAI's existing tool/file authority;
- does **not** require a Google File Search store;
- should be exposed to a Gemini model only when that exact model supports custom function calling and the current LocAI surface grants the file tool.

Do not make Local/Project file access depend on Google's hosted File Search toggle.

---

# 4. GEMINI UI / PRODUCT CORRECTIVES

All UI changes in this section should follow the Project's `LOCAI_UI_UX_SKILL.md` and `LOCAI_DESIGN_SYSTEM.md`, with current implementation/build intent taking precedence.

Do not redesign unrelated navigation or workspace composition.

## 4.1 New Models popover text wrapping

**File:** `src/components/NewModelsIndicator.tsx` plus its CSS.

Functionality is correct and must be preserved:

- fresh discovery;
- persisted acknowledgment;
- fresh vs awaiting-qualification sections;
- Learn & Integrate routing.

Fix only the visual defect where the expanded "What integrated means" text / inline code refuses to wrap cleanly.

Use safe wrapping for long code/identifiers:

- `overflow-wrap: anywhere`;
- `word-break` only where needed;
- `min-width: 0` on flex/grid children;
- no horizontal overflow.

Do not rewrite the copy or lifecycle behavior unless needed for layout.

## 4.2 Gemini Interact rail must use the current LocAI visual control language

**Files:**

- `src/components/GeminiChatConfigPanel.tsx`
- reusable control primitives in `ChatConfigPanel.tsx`, `TurnBudgetSection.tsx`, or a small shared extraction if necessary.

Current Gemini rail still looks like an older form:

- generic number input for Temperature;
- generic number input for Max Tokens;
- different visual language from GPT/xAI/Claude rails.

Required result:

- provider-accented segmented controls/sliders consistent with current Interact;
- actual model-capability authority decides whether a control exists/is enabled;
- no page-local guess about Gemini capabilities;
- disabled/provider-default controls explain why rather than showing meaningless editable fields.

Keep this a focused component cleanup. Do not re-architect all rails.

## 4.3 Remove Gemini's user-facing Max Tokens control

LocAI removed user-facing Max Tokens governance globally in earlier branches in favor of:

- model/provider output contracts internally;
- tool-round ceiling;
- dollar/turn ceiling.

Gemini's separate legacy panel escaped that cleanup.

Remove the Gemini `Max tokens` number field from user UI.

Internal `maxOutputTokens` support may remain where:

- the provider contract requires a hard technical cap;
- internal safety/governance uses it;
- old history/config needs migration.

Do not expose a new per-turn user knob.

Display-only wording, if useful:

> Output — Automatic · model limit

Do not imply the user is manually controlling the provider max.

## 4.4 Restore Gemini system-prompt presets

Do not create new copy.

The shared preset authority already exists through `presetsFor(...)` / existing generic preset sets.

Restore the current Interact preset chips for Gemini:

- General
- Advice
- Research
- Code
- Writing
- Concise

Use the same saved-system-prompt behavior and visual language as other providers.

Do not duplicate a Gemini-specific preset database.

## 4.5 Clarify provider-owned/provider-managed labels

Current labels are technically meaningful but user-hostile.

Prefer simple product language:

- **Temperature — Provider default**
- **Output — Automatic · model limit**

Tips/hover copy may explain why.

Do not create a new provider terminology taxonomy in this patch.

## 4.6 Gemini tools must be exact-model and surface driven

`src/utils/appTools.ts` currently has a broad `^gemini-` tool-capable allow-list.

Do not assume every Gemini text ID can safely consume custom tools.

Prefer the existing profile authority:

- `modelProfile`
- `capabilityState(..., 'functionCalling')`
- exact curated profile facts

for Gemini tool eligibility.

At minimum:

- a verified `true` may enable LocAI app/file functions;
- `false` disables them;
- `unknown` does not confidently expose a callable control.

Keep provider-hosted tools in `toolCapabilities.ts`.

### LocAI file tools

Verify that Gemini on:

- Projects;
- Roundtable;
- Hub;

receives the same LocAI-controlled file functions allowed by that surface/role **without** requiring `fileSearchStore`.

The hosted Google File Search toggle remains separate.

Do not add Gemini Computer Use in v6.7.

## 4.7 Gemini exact-model pricing must be visible again

Owner visual smoke found:

- Gemini composer token/cost estimate blank;
- Generate estimate missing;
- Chat telemetry receipt with no cost.

Distinguish two cases.

### Exact qualified model

For an exact priced model such as `gemini-3.8-flash`:

- composer estimator must use the shared exact pricing authority;
- telemetry receipt must settle/display exact cost when usage is returned;
- Global Ledger / lifetime spend / session spend must receive the charge;
- Generate estimate should show exact/appropriate estimate where the contract supports one.

### Dynamic alias

For `gemini-flash-latest` / other rolling aliases:

- do not borrow a price;
- label clearly:
  > Dynamic alias · exact price unknown until the served model is known
- preflight stays Unknown where the served model is unresolved;
- if the response identifies a served exact model and settlement can safely use that exact model, record requested alias vs served model and settle against the served model.

No blank mystery state.

## 4.8 Omni Tips / explanation

Keep existing useful tips and make them clearer.

Explain:

1. Omni is conversational/stateful video generation/editing.
2. Veo is a separate long-running generation family with explicit duration/resolution constraints.
3. local/Gallery bytes remain canonical.
4. an uploaded video may egress temporarily through Google Files when required by size/API shape.
5. Google standard File API uploads persist for 48 hours; LocAI retains the local source.
6. 720p has an official seconds→tokens conversion; other resolutions may have unknown preflight cost and settle from returned usage.
7. normal non-file text/image requests should not imply that everything is uploaded to Google Files.

Do not redesign the Omni surface.

## 4.9 Published Pricing lifecycle truth

**Relevant files:**

- `src/data/geminiPricing.ts`
- `src/utils/exactPricing.ts`
- `src/utils/pricingRegistry.ts`
- `src/components/HubLedgerEvidence.tsx`

Current Published Pricing must not present shutdown Preview IDs as ordinary current models with "Unknown" prices.

Required behavior:

- current GA/active rows show current exact prices;
- shutdown/retired IDs are filtered from the normal current-pricing view or clearly placed/labeled Historical/Retired;
- current replacements are visible with exact prices;
- aliases with no exact rate remain explicitly Unknown;
- do not guess prices.

At minimum ensure the current image rows show:

- `gemini-3.1-flash-lite-image`
- `gemini-3.1-flash-image`
- `gemini-3-pro-image`

with §3.2 rates.

Do not let `nano-banana-pro-preview` appear as a current unknown-priced model merely because an old picker/history used the string.

---

# 5. PRICING / ESTIMATOR AUTHORITY CLEANUP

This section is one corrective, not a pricing-system rewrite.

## 5.1 One exact authority for current live UI

Current/live consumers must derive from:

- `exactPricing.ts`
- `pricingRegistry.ts`
- dated provider pricing data

and never from an accidental page-local `costPerM` or neighbor-prefix result.

Audit only the consumers implicated by this patch:

- Interact composer estimate;
- Gemini telemetry receipt;
- Generate estimate;
- Global Ledger / Published Pricing;
- Hub preflight/estimates where Gemini exact IDs are involved.

Do not audit every historical release component.

## 5.2 Preserve requested vs served model

Fallback or dynamic serving must retain:

- requested model/alias;
- served exact model when provider exposes it;
- price authority used;
- estimate confidence.

Actual settlement should use the exact served model where safe.

## 5.3 Search surcharge truth

Do not assume a Google Search call costs $0.

Represent:

- token/model inference cost normally;
- Search surcharge as quota-dependent;
- 5,000 free Gemini 3.x search requests shared monthly;
- then $14/1,000 requests;
- provider may perform multiple queries per user request.

If LocAI cannot know remaining quota, preflight must say so rather than pretending certainty.

---

# 6. TEST STRATEGY — TARGETED FIRST, ONE FULL PASS, ONE PROMOTING BENCH

The current checkpoint already contains extensive proof. Do not rerun the entire universe after every edit.

## 6.1 During implementation: run only affected suites

### Discovery/selectability

Update/run:

- `tests/model-discovery/v67-discovery-truth.tsx`
- `tests/model-discovery/lifecycle-registry.tsx`
- `tests/model-discovery/supported-catalog-reconciliation.ts`
- relevant exact-model census/profile tests
- one new/extended test proving an unknown live ID is discovered but absent from production pickers/Hub until qualified
- one test proving Model Sweep and New Models report the same canonical lifecycle result

Required fixture:

- use a synthetic `gpt-6.1-sol`-like future ID or the literal ID as a no-network fixture;
- do not integrate it.

### Hub continuation

Update/run:

- `tests/surface-parity/gemini-turn-identity.ts`
- the smallest Hub execution/sender test needed to drive a real resumable Hub Gemini task.

Replace the stale test concept:

> Hub is always one-shot

with:

> one-shot when actually independent; exact envelope continuation when assistant history is preserved.

### Video/PDF serialization

Add/update one request-shape suite proving:

- inline video reaches Interactions;
- PDF/document reaches Interactions;
- Files URI reaches Interactions;
- unsupported/oversize routing uses the shared file authority;
- a recognized part is never silently dropped.

### UI/product fixes

Use mounted/local tests only:

- New Models popover layout classes/style contract includes safe wrapping;
- Gemini rail renders model-appropriate thinking/temperature UI;
- Gemini rail has no Max Tokens editor;
- Gemini preset chips render and update system prompt;
- current model picker excludes shutdown/ineligible models;
- current image picker excludes dead preview aliases;
- exact-model cost renders;
- dynamic alias explicitly renders Unknown;
- Omni tips contain Files egress / local canonical / Veo distinction.

No screenshot testing required.

### File-tool truth

Add/extend sender tests proving:

- Gemini Projects gets LocAI file functions when surface authority grants them;
- Gemini Roundtable gets only seat-authorized file functions;
- Gemini Hub gets role/task-authorized file functions;
- none of those require `fileSearchStore`;
- Google File Search remains a separate hosted tool.

## 6.2 Do not re-prove unrelated systems individually

Do not spend time rerunning isolated suites for:

- Sonnet 5.5 contract, unless one of these edits touches Anthropic shared code;
- Runtime-II verifier truth, unless Hub shared edits directly break it;
- Chess canary;
- Veo core transport if only picker/pricing metadata changed;
- Omni stateful continuation if only Tips/pricing presentation changed;
- unrelated providers.

They will still be covered by the one final full suite and Full Release Bench.

## 6.3 Final deterministic qualification sequence

After targeted corrections are green:

1. `npm ci --ignore-scripts` if dependencies are not already installed.
2. `npx tsc -b --pretty false`
3. `npm test`
4. `npm run build` if the Bench's build lane has not already produced the exact final `dist/`.

Run each **once** after the final source edits. Fix only actual failures caused by this closure.

## 6.4 Run the Full Release Bench once, directly with `--promote`

Do **not** do a successful no-promote Bench followed by a duplicate promote Bench.

`scripts/bench-run.mjs` is fail-closed:

- it always writes the immutable run record;
- with `--promote`, it promotes only if `gate.ok`;
- if the gate fails, it explicitly refuses promotion and exits non-zero.

Therefore, once targeted tests + typecheck + full `npm test` are green, run the real full-release Bench **once with `--promote`**.

Use:

- primary original v6.7 plan;
- `V6_7_ERRATA_1.md`;
- `V6_7_ERRATA_2.md`;
- this finalization addendum as the final `--addendum`.

If it FAILS:

- do not package;
- fix only the named unproven/contradicted claims;
- rerun the smallest affected tests;
- rerun the Full Release Bench with `--promote`.

If it PASSES:

- do not edit the source tree again.

## 6.5 Preserve owner-smoke and Self-Build semantics

The existing owner-smoke claims remain pending until the owner runs them.

The cloud-recovery Self-Build benchmark claims remain visibly UNEARNED/DEFERRED. Do not mark them Passed.

A cloud-engineered v6.7 may ship without earning:

> LocAI built LocAI.

---

# 7. FINAL PACKAGING

Only after a genuine promoted Bench PASS:

1. rebuild `dist/` from the exact promoted tree if required by the package flow;
2. do not edit source after promotion;
3. package with the gated release packager;
4. final archive:
   - `LocAI-studio_v6_7_0.zip`
5. final inner folder:
   - `LocAI-studio_v6.7.0/`
6. exclude:
   - `.git`
   - `node_modules`
   - `.locai`
   - temp workspaces/caches
7. include the fresh `dist/`;
8. verify normalized promoted-candidate fingerprint == packaged-candidate fingerprint;
9. report the explicit MATCH.

Update, in place:

- `BUILD_STATE.md`
- `LOCAI_START_HERE` / current master start document if that is the active project convention
- `LOCAI_HISTORY`
- `LOCAI_CODEMAP`
- v6.7 changelog
- owner-smoke checklist
- in-app Releases page
- current qualification docs

Do not create redundant new product docs except:

- this finalization addendum;
- immutable qualification run artifacts generated by Test Bench.

Archive/retain earlier failed qualification history honestly.

---

# 8. FINAL OWNER-SMOKE HANDOFF

Do not run these for the owner.

Deliver the existing owner smoke checklist, updated for this closure.

Highest-value live smokes after promotion:

1. Gemini 3.8 exact-ID Interact:
   - streaming;
   - correct Thinking control;
   - no Temperature where unsupported;
   - no Max Tokens UI;
   - exact cost estimate + receipt;
   - reload/continuation.

2. Gemini Google Search:
   - existing grounded-search popover preserved;
   - suggestions/citations;
   - no duplicate provider call;
   - cost/quota wording honest.

3. Gemini local file/tool behavior:
   - Project file access without Google File Search store;
   - surface permissions intact.

4. Gemini Generate:
   - current image models only;
   - one low-cost image generation if desired;
   - exact price/estimate;
   - Gallery metadata.

5. Omni:
   - GA model only;
   - guidance understandable;
   - one low-cost generation/edit if desired;
   - lineage and actual settlement.

6. Sonnet 5.5:
   - one low-cost exact-model turn;
   - lowest/no-up-front-thinking resolves correctly;
   - exact pricing.

7. New Models / Model Sweep:
   - both surfaces agree on lifecycle;
   - an unqualified live model is not production-selectable.

8. Self-Build / Chess:
   - only after v6.7 is promoted;
   - this remains the benchmark needed to earn the Self-Build claim.

---

# 9. STOP CONDITIONS

Stop and report rather than expanding scope if:

- the canonical discovery store cannot be made authoritative without replacing the working New Models lifecycle;
- qualifying selectability requires deleting working curated profiles rather than filtering raw live IDs;
- Hub continuation cannot persist/replay exact Gemini envelopes without weakening Hub containment;
- video/PDF serialization would require a new provider storage database;
- exact pricing cannot be displayed without guessing a neighboring model's price;
- a current model's first-party lifecycle contradicts the frozen §3 facts;
- the Full Release Bench fails on an unrelated historical regression that predates the checkpoint.

Do not "solve" a stop condition with broad refactoring.

---

# 10. DEFINITION OF DONE

v6.7.0 finalization is done when all of the following are true:

> The working New Models lifecycle remains intact, including fresh vs previously viewed / awaiting qualification.

> Account Model Sweep reads/writes the same canonical lifecycle truth and can no longer say "all known" when canonical discovery says New.

> A raw live provider model cannot enter production selectors merely because the provider listed it.

> Current Gemini selectors are surface/lifecycle honest; shutdown preview/image/Omni IDs are not ordinary production choices.

> Current Veo 3.1 Preview IDs remain available because they are current, proving the filter is lifecycle-aware rather than string-aware.

> Gemini Hub continuation preserves exact stateless provider envelopes when the Hub task really continues.

> Generic Gemini video/PDF inputs reach the wire and never vanish after routing.

> Unknown frontier IDs never inherit neighboring pricing in current UI/preflight/settlement.

> Gemini Interact controls match current LocAI UI quality and are model-capability driven.

> Gemini has no user-facing Max Tokens editor.

> Existing system-prompt presets are restored on Gemini Interact.

> Exact Gemini models show cost estimates/receipts; dynamic aliases show explicit Unknown rather than fake or blank pricing.

> Google File Search and LocAI file access remain separate concepts; Gemini can use LocAI-authorized file tools without a Google File Search store.

> Gemini Computer Use remains deferred.

> Omni explains its relationship to Veo, provider state, Google Files egress and local canonical assets.

> Published Pricing presents current exact Gemini image/Omni/Veo pricing honestly and does not treat shutdown preview IDs as current unknown-priced products.

> Typecheck passes.

> One final `npm test` passes.

> The Full Release Bench passes with this addendum and promotes the exact tree.

> The gated final ZIP fingerprint matches the promoted candidate.

---

# 11. MACHINE-READABLE FINALIZATION ADDENDUM

Append/store this plan as the last v6.7 contract addendum and grade these claims in addition to the existing v6.7 claims.

```yaml
release: "6.7.0"
schema: "locai-build-claims-v1"

claims:
  - id: model.discovery.single_lifecycle_sweep
    required: true
    evidence: [production-mount, production-behavior]

  - id: model.selectability.qualified_only
    required: true
    evidence: [production-callsite, production-behavior]

  - id: model.selectability.surface_lifecycle
    required: true
    evidence: [production-mount, production-behavior]

  - id: gemini.hub.continuation_envelope
    required: true
    evidence: [production-callsite, production-behavior, wire-request]

  - id: gemini.multimodal.video_pdf_wire
    required: true
    evidence: [production-callsite, production-behavior, wire-request]

  - id: pricing.no_neighbor_frontier_fallback
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.ui.new_models_wrap
    required: true
    evidence: [production-mount, production-behavior]

  - id: gemini.ui.interact_control_parity
    required: true
    evidence: [production-mount, production-behavior]

  - id: gemini.ui.no_max_tokens
    required: true
    evidence: [production-mount, production-behavior]

  - id: gemini.ui.system_presets_restored
    required: true
    evidence: [production-mount, production-behavior]

  - id: gemini.pricing.exact_visible
    required: true
    evidence: [production-mount, production-behavior]

  - id: gemini.pricing.alias_unknown_honest
    required: true
    evidence: [production-mount, production-behavior]

  - id: gemini.generate.current_lifecycle_models
    required: true
    evidence: [production-mount, production-behavior]

  - id: gemini.omni.guidance_truth
    required: true
    evidence: [production-mount, production-behavior]

  - id: gemini.locai_file_tools
    required: true
    evidence: [production-callsite, production-behavior]

  - id: published_pricing.lifecycle_truth
    required: true
    evidence: [production-mount, production-behavior]
```

---

# 12. HANDOFF REPORT FORMAT

Return:

1. final archive link;
2. final git/checkpoint commit SHA;
3. typecheck result;
4. final `npm test` file/suite counts;
5. promoted Bench run ID;
6. primary plan + ordered addenda hashes;
7. final candidate normalized file count/fingerprint;
8. packaged normalized file count/fingerprint;
9. explicit fingerprint MATCH;
10. owner-smoke list still pending;
11. Self-Build benchmark still UNEARNED until the registered-root post-release benchmark succeeds.

Do not hand back another "almost final" package as though it were release-ready.

If the gate fails, hand back the exact failure list and current stable checkpoint instead.
