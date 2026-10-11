## v6.2.1 update — 9 September 2026

v6.2.1 implementation status: tool omission on compatible Project/RT requests repaired and offline-tested; lazy KeepAlive and Gallery activation/batch reads implemented; visible capacity and Account/New Chat changes implemented; Hub direct-plan/Tips and preview scope implemented. Silent reload root cause and actual Chrome performance remain unconfirmed. Do not mark live smoke results passed until Ty reports them.

---

# LocAI v6.2 — Spend / Context Bug Ledger

This is separate from roadmap features. **Fixed** means the class/call path was changed; **Mitigated** means provider/account uncertainty remains and is now exposed honestly.

| ID | Status | Finding / v6.2 disposition |
|---|---|---|
| SPEND-001 | **Fixed** | Projects dollar ceiling now reaches provider request budgets. |
| SPEND-002 | **Fixed** | Gemini Projects usage is propagated. |
| SPEND-003 | **Fixed** | Gemini Roundtable no longer records real usage as $0. |
| SPEND-004 | **Fixed** | Roundtable budget enforcement occurs per underlying request. |
| SPEND-005 | **Fixed** | Hub no longer silently injects a Lead into one-role crews. |
| SPEND-006 | **Fixed** | Hub parallel requests use atomic role+job reservations. |
| SPEND-007 | **Fixed** | Kimi Compare no longer maps unknown pricing to zero. |
| SPEND-008 | **Fixed** | Gemini Compare forwards spend globally. |
| SPEND-009 | **Fixed** | Compare image paths now trace/reconcile xAI/OpenAI/Gemini spend rather than zero/fixed placeholders where evidence exists. |
| SPEND-010 | **Fixed** | Direct GPT Image requests receive normalized receipts instead of forced $0. |
| SPEND-011 | **Fixed** | Compare Video xAI/Gemini spend is traced/forwarded. |
| SPEND-012 | **Made honest** | Project output remains a LocAI 32,768-token/request cap for v6.2; UI now describes it as such rather than “model maximum.” |
| SPEND-013 | **Fixed** | Project tool-round setting reaches Claude and Gemini as well as OpenAI-shaped transports. |
| SPEND-014 | **Fixed** | Gemini Roundtable hidden 12-message trim removed. |
| SPEND-015 | **Fixed** | Six-tool-round Roundtable constant became visible configurable 1–12 setting. |
| SPEND-016 | **Fixed default** | Roundtable changed from automatic full-file replay to index/on-demand; full replay is explicit opt-in. |
| SPEND-017 | **Intentional + traced** | Extra prose recovery after a tool-only Roundtable response remains behavior, but it is a separate budgeted trace child. |
| SPEND-018 | **Fixed** | Planner no longer asks Lead to create a review in addition to LocAI's closing review. |
| SPEND-019 | **Fixed** | Hub copy reports planning cost before approval. |
| SPEND-020 | **Fixed** | Hub unknown pricing no longer becomes `[0,0]` for guaranteed budget arithmetic. |
| SPEND-021 | **Fixed conservatively** | Cached input no longer falls out of generic cost math as free; authoritative provider actuals supersede estimates when available. |
| SPEND-022 | **Fixed + generalized** | The >272K OpenAI full-request multiplier is used by the active path for Astra and every currently offered 1.05M family that publishes the same rule. |
| SPEND-023 | **Fixed** | xAI long-context pricing is applied to the full applicable request. |
| SPEND-024 | **Mitigated** | Retries are separate trace rows/budget attempts; ambiguous failures retain reservation under a hard ceiling. Provider-side billing after a dropped connection remains inherently unknowable locally. |
| SPEND-025 | **Fixed contract / traced** | Gemini retry/fallback no longer relies on “no double-charge risk” as a financial invariant; attempts are tagged separately. |
| SPEND-026 | **Fixed** | Anthropic Web Search gets `max_uses`, preflight allowance, successful-use accounting. |
| SPEND-027 | **Mitigated honestly** | Gemini Search query count + possible fee recorded; exact account free-bucket state is not available per request. |
| SPEND-028 | **Fixed** | Project message usage now aggregates every continuation instead of retaining only the final hop. |
| SPEND-029 | **Fixed** | xAI TTS updated from stale $4.20/M to $15/M characters. |
| SPEND-030 | **Fixed** | Quick Ask Gemini Flash-Lite pricing updated. |
| SPEND-031 | **Fixed** | xAI video extension/generation receipts propagate to spend writers where provider cost is available. |
| SPEND-032 | **Fixed in authoritative trace** | OpenAI embeddings have usage-derived Request Trace receipts. Legacy global provider float is not yet universally receipt-driven; documented limitation. |
| SPEND-033 | **Fixed** | Kimi fallback uses `kimi-k2.7-code-highspeed`. |
| SPEND-034 | **Contract amended** | Memory local I/O is $0 provider fee; model context/tool continuation is not declared free. |
| SPEND-035 | **Docs corrected** | Research no longer claims Astra long-context pricing is wired unless the active runtime path is checked. |
| NEW-001 | **Fixed** | Gemini Compare priced a chat answer with the Gemini image-model ID. |
| NEW-002 | **Fixed** | Text→Image batch spend multiplied the already-batched estimate by image count a second time. |
| NEW-003 | **Fixed** | Veo 3.1 used flat $0.75/$0.40 request estimates despite per-second billing. |
| NEW-004 | **Fixed** | Sora remix completion could disappear from legacy spend; successful responses now derive cost from returned model/size/seconds. |
| NEW-005 | **Fixed** | App-tool image generation could bypass the same spend writers used by native image pages. |
| NEW-006 | **Fixed** | GPT Image 2 and GPT-5.4 Mini pricing constants were stale against current official docs. |
| NEW-007 | **Fixed** | xAI Chat was adding hosted-tool list-price estimates to global spend even though `usage.cost_in_usd_ticks` already includes server-side tool charges, double-counting those calls. |
| NEW-008 | **Fixed** | OpenAI long-context accounting initially applied the >272K multiplier only to Astra; current GPT-5.6 Sol/Terra/Luna, GPT-5.5 and GPT-5.4 publish the same full-request multiplier. |
| NEW-009 | **Fixed** | OpenAI postflight derived cost treated cached tokens at full input price despite provider-reported cached-token counts and published cached rates; v6.2 now prices known cached tokens at the model's cached rate. |
| NEW-010 | **Fixed** | Kimi `$web_search` had a separate $0.005 executed-search fee that token-only accounting omitted. The search continuation now reserves, traces and reconciles that verified service fee. |
| NEW-011 | **Fixed** | Kimi postflight receipts ignored provider-reported cached-token counts even though current K3/K2.7 Code/K2.6 cache-hit rates are published. Known cache hits now use their published discounted rate; unverified Highspeed pricing remains unknown. |
| NEW-012 | **Fixed before release** | Final expanded typecheck caught a v6.2-only xAI TTS preview typo (`estimatedCostUsd` vs `estimatedUsd`) that would have failed the local TypeScript gate. Corrected before packaging. |

## Structural result

The durable fix is not the table above. It is the invariant introduced by v6.2: **a billable provider request should not exist without a trace/receipt path, and unknown billing state must remain unknown rather than being normalized to zero.**
