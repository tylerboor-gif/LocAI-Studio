# LocAI / TAI — Four New Models: Verified Reference

**Research verified:** November 12, 2026  
**Scope:** Claude Fable 5.2 · GPT-6.1 Terra · Gemini 4 Carbon · Gemini 4 Hydrogen  
**Prices:** USD per **1 million tokens**, provider Standard API rates unless stated otherwise. Output prices include reasoning/thinking tokens where the provider bills them. Account access and successful live calls inside LocAI have **not** been verified by this reference.

## At a glance

| | Claude Fable 5.2 | GPT-6.1 Terra | Gemini 4 Carbon | Gemini 4 Hydrogen |
|---|---|---|---|---|
| Provider | Anthropic | OpenAI | Google | Google |
| Exact API model ID | `claude-fable-5-2` | `gpt-6.1-terra` | `gemini-4-carbon` | `gemini-4-hydrogen` |
| Available as of | Nov 9, 2026 | Oct 26, 2026 | Nov 10, 2026 | **Nov 12, 2026** |
| Context | 1M | 1,050,000 | 1,048,576 **shared** | ~1M **shared** |
| Ordinary output ceiling | 128K | 128K | 65,536* | ~64K* |
| Input $ / M | **$8** | **$1**† | **$2 → $4** Dec 1 | **$1.50** |
| Output $ / M | **$40** | **$5**† | **$10 → $20** Dec 1 | **$7.50** |
| Cached input read $ / M | $0.20 | $0.05† | $0.10 → $0.20 Dec 1 | $0.075 |
| Thinking levels | low, medium, **high** default, xhigh, max | none, low, **medium** default, high, xhigh, max | low, **medium** default, high | low, medium, **high** default, xhigh |
| Free API tier | No standard free tier stated | No | **No** | **Yes**, subject to quotas/privacy terms |

\* Google's normal response ceiling depends on API transport; “long decode” is a separate continuation mechanism, **not** an ordinary one-shot 1M-token response.  
† Terra pricing changes for **more than 272,000 input tokens**: **the whole request**, not merely the excess, is billed at 2× input/cache and 1.5× output (thus $2 input / $7.50 output / $0.10 cache read per million at that tier).

## Claude Fable 5.2 — Anthropic

- **ID / positioning:** `claude-fable-5-2`; demanding reasoning, deep research and long-running agent work.
- **Inputs/outputs:** text and images in; text out. **1M context, 128K max output.** June 2026 knowledge cutoff.
- **Standard pricing:** $8 input / $40 output / $0.20 cache read; cache writes $10 (5 minutes) or $16 (1 hour). Batch is half base input/output; optional Fast mode is **$16 input / $80 output**.
- **Reasoning:** adaptive thinking is **always on**. Use `effort`; manual `budget_tokens` thinking mode is unsupported. Do not send unsupported sampling controls (`temperature`, `top_p`, `top_k`). Forced `tool_choice` of `any` or a named tool returns HTTP 400.
- **History compatibility:** returned thinking blocks are tied to the earlier conversation prefix. Modifying the bound system/tools/history can yield HTTP 400; older Claude models cannot reuse Fable 5.2's thinking blocks. Relevant for host-side history packing and model switches.
- **Privacy / lifecycle:** Anthropic requires **30-day retention**, absent express exception. Active; no retirement sooner than November 9, 2027.
- **Sources:** [Official model specification](https://platform.claude.com/docs/en/models/fable-5-2/overview) · [Breaking changes](https://platform.claude.com/docs/en/models/fable-5-2/whats-new-fable-5-2)

## GPT-6.1 Terra — OpenAI

- **ID / positioning:** `gpt-6.1-terra`; cost-efficient, high-capacity reasoning and tool workflows.
- **Inputs/outputs:** text and images in; text out. **1,050,000 context; 128K max output; 922K maximum input.** Knowledge cutoff June 1, 2026.
- **Standard pricing up to 272K input tokens:** **$1 input / $5 output / $0.05 cached input read**; prompt-cache writes $1.25 (30 minutes) or $2.50 (12 hours).
- **Standard pricing above 272K input tokens:** **$2 input / $7.50 output / $0.10 cached input read**; $2.50 (30-minute write) or $5 (12-hour write). The elevated rate applies to **all tokens in that request**. At exactly 272,000, base pricing still applies.
- **Reasoning:** `none`, `low`, `medium` (default), `high`, `xhigh`, `max`. With reasoning other than `none`, omit incompatible sampling/log-probability fields.
- **API:** use **Responses API** for tool-calling; don't assume a Chat Completions text-only route has the same tools.
- **Sources:** [Official model specification](https://developers.openai.com/api/docs/models/gpt-6.1-terra) · [API pricing](https://developers.openai.com/api/docs/pricing)

## Gemini 4 Carbon — Google

- **ID / positioning:** `gemini-4-carbon`; frontier complex reasoning, engineering and science.
- **Inputs/outputs:** text, images, audio, video and documents in; text out. **1,048,576 combined input/output/thinking tokens.** Normal output ceiling about 65,536; longer generation requires supported continuation.
- **Standard pricing through November 30, 2026:** **$2 input / $10 output / $0.10 implicit cache read**.
- **Standard pricing beginning December 1, 2026:** **$4 input / $20 output / $0.20 implicit cache read**. This date is effective for new usage; don't reprice older receipts.
- **Reasoning:** `low`, `medium` (default), `high`; no `xhigh`. Use transport-correct `thinking_level`; don't send `thinking_budget` or `MINIMAL`.
- **Caching and access:** implicit caching **only**; explicit caching unsupported. **Paid API tier only.** Google Search/Maps grounding may add separate usage charges.
- **Sources:** [Model page](https://ai.google.dev/gemini-api/docs/models/gemini-4-carbon) · [Official pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-4-carbon)

## Gemini 4 Hydrogen — Google (new November 12)

- **ID / positioning:** `gemini-4-hydrogen`; Google's newly released fast, efficient coding and agent-workflow model. Distinct from Carbon, not an alias.
- **Inputs/outputs:** text, images, audio and video in; text out. **About 1M combined context.** Normal synchronous output about 64K; extended decode requires supported continuation.
- **Standard paid pricing:** **$1.50 input / $7.50 output / $0.075 implicit cache read**. No December 1 uplift announced as of this research.
- **Other published paid modes:** Batch and Flex each $0.75 input / $3.75 output / $0.0375 cache read; Priority $2.70 / $13.50 / $0.135.
- **Reasoning:** `low`, `medium`, **`high` default**, `xhigh`. Do **not** inherit Carbon's thinking enum or default without checking exact API request-shape handling.
- **Caching:** implicit only; explicit caching unsupported. **Free API tier exists**, subject to availability/rate limits.
- **Privacy distinction:** Google's **free** API tier may use submitted content to improve products; Google's **paid** API tier says it does not. This is particularly important for personal assistant requests.
- **Knowledge cutoff:** March 2026 per model card; use live sources for current facts.
- **Still to prove:** account-specific availability/limits, Hydrogen's full supported tool matrix, precise endpoint-specific `xhigh` request syntax, and an actual live model response. Model visibility in a popover is *discovery*, not a completed integration.
- **Sources:** [Official announcement](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-hydrogen/) · [Official pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-4-hydrogen) · [Model card PDF](https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-4-Hydrogen-Model-Card.pdf)

---

**Scope note:** This is a **models-only fact reference**. No build plan, gate instructions, evaluation-framework plan or automatic change to LocAI's model roster is implied.
