# LocAI v6.2 — Provider Truth Snapshot

**Verified:** 8 Sep 2026  
**Policy:** this is a dated snapshot, not eternal truth. Live provider catalogs govern entitlement/available IDs; official provider docs govern published capability/pricing; the executable registry must be reconciled when either changes.

## xAI

Official: https://docs.x.ai/developers/pricing · https://docs.x.ai/developers/models · https://docs.x.ai/developers/cost-tracking

- Grok 4.6: 500k context; short-context $2/M input, $0.50/M cached, $6/M output; at ≥200k prompt the full request uses $4/$1/$12 long-context rates.
- `usage.cost_in_usd_ticks` is preferred postflight when returned because it is the provider-reported billed amount.
- TTS list price is $15/M characters; v6.1.2.1's $4.20/M constant was stale.
- Hosted tool products/rates are not interchangeable: Collections/File Search and Attachment Search have separate pricing.

## OpenAI

Official: https://developers.openai.com/api/docs/models · https://developers.openai.com/api/docs/pricing

- GPT-6 Astra: 1.05M context, 128k max output, $10/M input, $1/M cached, $50/M output.
- GPT-5.6 Sol: $4/M input, $0.40/M cached, $20/M output; OpenAI states this promotional rate is available at least through 21 Nov 2026.
- GPT-5.6 Terra: $2/M input, $0.20/M cached, $12/M output.
- GPT-5.6 Luna: $0.20/M input, $0.02/M cached, $1.20/M output.
- **Long-context rule:** GPT-6 Astra, GPT-5.6 Sol/Terra/Luna, GPT-5.5 and GPT-5.4 all publish the same >272K rule: the full request is billed at 2× input/cache and 1.5× output. GPT-5.4 Mini is 400K context and does not publish that surcharge.
- Postflight derived receipts use provider-reported cached-token counts at each model's published cached-input rate where known. Hard-ceiling preflight intentionally assumes cache misses because cache hits cannot be guaranteed before sending.
- GPT-5.4 Mini current list price is $0.75/M input and $4.50/M output.
- GPT Image 2 current standard token prices: text input $2.50/M, image input $4/M, cached image input $1/M, image output $15/M.
- Hosted services include web search $10/1k calls, file search $2.50/1k calls (plus storage), and hosted code/shell container fees starting at $0.03.
- Sora 2 / Videos API shutdown: **24 Sep 2026**.

## Google Gemini Developer API

Official: https://ai.google.dev/gemini-api/docs/pricing · https://ai.google.dev/gemini-api/docs/models · https://ai.google.dev/gemini-api/docs/deprecations

- Gemini 3.8 Flash introductory price through 31 Dec 2026: $0.75/M input, $3.75/M output including thinking; standard price doubles 1 Jan 2027.
- Gemini 3.1 Flash-Lite: $0.25/M text/image/video input, $0.50/M audio input, $1.50/M output.
- Gemini 3.x Google Search: 5,000 free search requests/month shared across 3.x models, then $14/1,000 individual queries. Per-request API data does not reveal remaining account allowance.
- Veo 3.1 is billed per successful generated second. Standard: $0.40/sec at 720p/1080p, $0.60/sec at 4K; Fast: $0.10/sec 720p, $0.12/sec 1080p, $0.30/sec 4K; Lite: $0.05/sec 720p, $0.08/sec 1080p. Google states unsuccessful generation is not charged.
- `gemini-3.8-flash` has no announced shutdown date as of this snapshot.

## Moonshot / Kimi

- Current cache-hit input rates used postflight when Moonshot reports cached tokens: K3 $0.30/M, K2.7 Code $0.19/M, K2.6 $0.16/M. K2.7 Code Highspeed remains unpriced unless an official rate can be verified.
- Hosted `$web_search` is $0.005 per executed search tool call plus the model tokens around it. v6.2 attaches this fee to the search continuation, so it participates in hard-ceiling reservation when the model itself is priceable.

Official: https://platform.kimi.ai/docs/models · https://platform.kimi.ai/docs/pricing/chat

- Current model list includes `kimi-k3`, `kimi-k2.7-code`, `kimi-k2.7-code-highspeed`, and `kimi-k2.6`.
- `kimi-k2.5` and `moonshot-v1` series retired 31 Aug 2026 and now return 404.
- File upload/extraction/storage can be free as an API operation while extracted document text passed to the model is still billed as model input. This distinction informed the v6.2 memory/file-cost contract amendment.

## Anthropic

Official: https://platform.claude.com/docs/en/about-claude/pricing · https://platform.claude.com/docs/en/models/fable-5-1/overview

- Claude Fable 5.1: 1M context, 128k max output, $10/M input and $50/M output; cache read $0.25/M; adaptive thinking is always on.
- Claude Sonnet 5's $2/M input and $10/M output introductory pricing became the standard price rather than increasing on 1 Sep 2026.
- Server web search is a separately metered service; LocAI now bounds `max_uses` and accounts successful search count.

## Build rule

Before each major build, verify the dated snapshot against official docs **and** compare it with the executable registries/senders. Updating prose alone does not repair runtime drift.
