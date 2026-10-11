# LocAI Studio v6.2.0 — Spend Integrity Foundation

**Base:** v6.1.2.1  
**Built:** 8 Sep 2026  
**Purpose:** make every billable model request observable, attributable, and budget-aware before the Projects/Hub redesign.

## What changed

### One request boundary

v6.2 adds `src/utils/inferenceBroker.ts`. Provider adapters keep their native schemas; the Broker owns the invariants that must not vary by surface:

- request/action identity and parent-child relationships;
- hard-budget reservations and reconciliation;
- retry/fallback/continuation visibility;
- normalized usage receipts;
- cost confidence (`actual`, `derived`, `estimated`, `unknown`, `local-zero`);
- context manifests for the payload ingredients LocAI can account for.

`unknown` is never converted to `$0` merely to keep arithmetic convenient.

### Request Trace

`src/utils/requestTrace.ts` stores a bounded local trace (1,800 rows) in IndexedDB. `RequestTracePanel` is exposed from Account → Diagnostics. It records counts and provenance, **not raw prompt/file/memory contents**.

One visible action can therefore show its actual fan-out: initial inference, tool continuation, retry, fallback, recovery, planning, worker, review, image/video/audio/embedding calls.

### Budgets are request-level

Hard ceilings are checked at the request boundary. Hub requests can reserve against both the role ceiling and job ceiling atomically, preventing parallel workers from independently seeing and spending the same remaining dollars.

Normal requests do not produce confirmation pop-ups. Ceilings are an explicit guardrail, not a budget-nagging workflow.

### Projects

- Per-turn dollar ceiling now reaches provider requests instead of stopping at the UI.
- Gemini usage now reaches Project/global accounting.
- Claude and Gemini now receive the Project tool-round setting.
- A Project assistant message aggregates input/output/cost across all continuations in that visible turn instead of showing only the final hop.
- The fixed 32,768-token per-request output cap is now stated honestly in the UI rather than described as the selected model's maximum.

### Roundtable

- Spend ceiling now applies to underlying requests, not only the next speaker.
- Gemini's hidden 12-message post-truncation was removed; the selected transcript policy reaches the adapter.
- Tool continuation limit is a visible 1–12 setting instead of a hidden six-round constant.
- Tool-only prose recovery remains intentional, but is traced and budgeted as another request.
- Gemini usage is retained.
- Project files now default to **Index + read on demand**. The previous behavior could replay up to 120k characters of full file bodies to every seat on every round. Full injection remains an explicit option with a multiplicative-cost warning.

### Hub

- A one-worker crew stays one worker; Hub no longer silently hires a Lead.
- Multi-role crews without a Lead follow the explicit blocking contract.
- The planner is no longer instructed to create a second final Lead review when LocAI already performs a closing review.
- Planning copy reports the paid planning cost before approval.
- Role + job ceilings use atomic overlapping reservations.
- Unknown pricing cannot masquerade as free under a guaranteed ceiling.

### Compare and utility surfaces

- Kimi Compare no longer enters accounting through a `$0` unknown-price path.
- Gemini Compare now reaches global spend.
- Gemini Compare chat cost uses the chat model that answered, not the image-model selection.
- Quick Ask Gemini pricing was updated.
- OpenAI embeddings are traced with provider usage-derived cost.
- xAI voice preview price updated to $15/M characters.

### Generative spend

- xAI image/video/text calls use provider-reported `usage.cost_in_usd_ticks` where returned; hosted-tool line items are not added a second time because xAI says that actual receipt already includes server-side tools.
- GPT Image requests are traced; OpenAI image-token usage is normalized into receipts where available.
- Gemini image calls are traced.
- Veo 3.1 pricing was corrected from flat per-request figures to current per-generated-second pricing.
- Sora direct and Compare paths are traced; successful remix uses returned model/size/duration for derived list-price accounting.
- Image generation invoked as an app tool reaches the same spend writers as native image pages.
- Fixed a Text → Image batch bug where a cost already calculated for `n` images was multiplied by `n` a second time.

### Hosted tools

- Anthropic Web Search now has an explicit `max_uses`, reserves that allowance under hard ceilings, and reconciles successful searches at the provider's published service rate.
- Gemini Google Search records exact query count and possible additional fee. Because the API does not expose the user's remaining shared monthly free-search allowance, LocAI does not fabricate an exact billed dollar figure.
- OpenAI Responses receipts include countable web-search and hosted code/shell service charges where the response gives enough evidence; service spend that cannot be reconstructed is marked unknown rather than zero.

### Provider pricing / accounting corrections

- OpenAI >272K long-context pricing is applied to GPT-6 Astra, GPT-5.6 Sol/Terra/Luna, GPT-5.5 and GPT-5.4 in the active request path.
- xAI long-context rates are applied to the full request when the threshold is crossed.
- OpenAI provider-reported cached input is priced at the published cached rate for known models; where another provider lacks an authoritative cached rate, the conservative full-input rate wins instead of treating cache as free.
- GPT Image 2 token rates updated to current published pricing.
- GPT-5.4 Mini updated to current published pricing.
- Gemini 3.8 Flash introductory and Gemini 3.1 Flash-Lite prices reconciled.
- Kimi K2.7 Code Highspeed fallback ID corrected.
- Kimi hosted `$web_search` now carries its verified $0.005/executed-search service fee into the continuation reservation and Request Trace instead of accounting only model tokens.
- Kimi provider-reported cached input is priced at the published cache-hit rate for K3, K2.7 Code and K2.6; unverified Highspeed pricing remains unknown rather than guessed.

### $0 testing

`src/utils/fakeProvider.ts` is a deterministic, network-free integrity harness. Diagnostics can run it without using cloud credits. It tests fan-out tracing, unknown-price blocking, hard ceilings, atomic parallel reservations, and estimate→actual reconciliation.

### Ollama

Ollama is integrated as a **local inference resource**, not flattened into every provider UI:

- probe local daemon;
- launch `ollama serve` through the existing local Node launcher only when requested;
- discover installed models;
- run a real local chat smoke test through the same Broker/Trace;
- report prompt/output tokens and timings with `$0 API` confidence;
- unload the selected model.

Ollama lifecycle is independent from Forge/Comfy. Hub role assignment is intentionally deferred until the Hub/Projects redesign; v6.2 establishes the adapter and test resource without expanding UI scope.

## Deliberately not redesigned

Provider spaces, Projects layout, Roundtable layout, Hub Mission Control, Forge, and unComfy retain their existing product shape. v6.2 changes the bones and the truth layer, not the visual identity.
