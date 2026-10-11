# LocAI provider research — current frozen v6.7.2 audit

## Bounded roster / wire audit — frozen 2026-10-01

This section uses the supplied v6.7.2 first-party facts; it is not a claim of fresh live provider research. Historical September notes below are historical. The exact catalog/contracts, current tool authority and production transport determine eligibility; raw provider discovery alone cannot grant capabilities.

| Curated scope | Current LocAI wire / roles | Costs and unresolved limits |
|---|---|---|
| OpenAI exact supported GPT/Codex contracts | Responses hosted shell (explicit container), Web/File Search and supported existing client tools; execution on Hub/Projects/Producer only | Container memory/session rates + tokens + hosted calls; expiry ≠ running-time cap. Global route, no global regional uplift. Provider skills are capability facts, not a new broad permission/orchestration layer. |
| Claude Sonnet 5.5 / Opus 5.5 current additions | Search/Fetch `20260318`, Code `20260521`, deferred client Tool Search regex `20251119`, scoped native MCP toolset; Code/Managed Agent workspace adapters | Runtime/quota account-dependent; current qualifying Search/Fetch pairing has no extra Code fee. Managed running-hour replaces Code-container fee. Managed entitlement remains an API/owner check. Older catalog models retain existing exact controls; no new Tool Search permission by family. |
| Pinned Gemini exact Interactions contracts | Ordinary Search/Code/File/URL plus Maps on the explicit verified ID list and Computer on 3.8/3.7 Flash only; native `antigravity-preview-09-2026` uses 3.8 Flash, background filesystem environment | Antigravity compute preview-free, inference/Search billed. Paid Search/Maps rates reserved; remaining shared free quota unknown. Binary inputs refused by this text-source adapter, with honest alternative selection. Consequential computer safety acknowledgements require existing approved client-tool result. |
| Grok 4.7 current additions | Single existing Code Interpreter/Execution, separate Attachment input-file search and Collections `file_search` with required collection IDs, scoped remote MCP | Web/Code/Attachment/Collections rates; X charged per fetched post/profile, not per call. Actual cost ticks override derivation while retaining dimensions. `max_turns` is not a parallel-call guarantee. Older IDs gain no new file-search eligibility by regex. |
| Direct DeepSeek curated roster | Existing client functions/JSON controls; no ignored hosted builtins | No new hosted tool toggle or made-up rate. |
| Existing curated Kimi builtin-search path | Native `$web_search` declaration retained on every continuation; echo native tool result, permit mixed client rounds, bounded tools-free terminal synthesis | Native tool fee unresolved, Unknown; no conversion of token subtotal to all-in actual. Basic/Pro standalone search helpers are separate services. Broader tool ecosystem remains §14 research. |
| Existing Z.ai / GLM path | Existing exact request qualification preserved; no ecosystem expansion | Hosted-search tool fee unresolved; exact tools/transport/eligibility require named future research. |
| Existing Alibaba Tokyo/Global path | Only the validated builtin agent-policy Search wire; no new MCP wire | Builtin USD 0.000573411/call; Search MCP CNY 29/1,000 after 2,000 free calls is a different service, no guessed FX. Exact region/model qualifications remain required. |

Frozen primary references: [OpenAI pricing](https://developers.openai.com/api/docs/pricing), [Claude tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview), [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing), [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing), [Interactions](https://ai.google.dev/gemini-api/docs/interactions), [xAI models/tools](https://docs.x.ai/docs/models), [Kimi builtin-tools guide](https://platform.moonshot.ai/docs/guide/use-kimi-API-to-complete-tool-calls), [Alibaba Search](https://www.alibabacloud.com/help/en/model-studio/web-search). Source/effective dates and native currency live in `servicePricing.ts`; tokenizers remain token authorities, not price tables.

Explicit research backlog: Kimi Code-Runner/QuickJS/Excel/Fetch/Memory/Rethink/Random Choice/Convert/Base64 and third-party MCP; GLM hosted Search/MCP/code/files/rates/exact IDs; Qwen Tokyo/Global Search/extractor/MCP/image-search/code/agents/exact economics. Universal LocAI VM, Interact workspace escalation and Luna/Decisions remain future design. This release repairs native search and current validated wires without pretending those ecosystems are integrated.

## Historical research (unchanged context)

# LocAI provider research — 2–3 September 2026

Compiled 3 Sep 2026 (JST) against official docs and first-party pricing pages as they stood on 2 Sep 2026. Project snapshot audited: **LocAI Studio v5.2.8** (`artifacts/LocAI-studio_v5.2.8.zip`). **v5.2.8.1 addressed audit items A1–A7, A9, A13, A15** (prices, grok-4.6 cost row, Fable 1M / cache-hit 0.025×, Kimi Responses, shared 502 retry, `toolCapabilities.ts` header). Live `/v1/models` remains the authority for IDs.

This file is research, not a source of truth for model IDs. Live `/v1/models` (or the provider equivalent) remains the authority. Pricing here is list price from vendor pages; the app's spend ledger is still an estimate unless the provider returns usage the app already reads.

**What was verified**

- Official docs pages for xAI, OpenAI, Gemini, Moonshot/Kimi, and Anthropic (models, pricing, tools, endpoints).
- v5.2.8 wire: `vite.config.ts` proxies, `src/utils/api.ts` (`sendChatMessage` / `sendChatViaResponses`), `src/utils/anthropic.ts` (`sendClaudeMessage`), `src/utils/openai.ts`, `src/utils/kimi.ts`, `src/utils/toolCapabilities.ts`, `src/spaces.ts`.

**What was not verified**

- Live calls with Ty's keys. No 502 was reproduced here.
- Vertex AI / Bedrock / Azure Foundry SKUs (LocAI talks to first-party APIs only).
- Whether a given key is entitled to preview / cyber / limited models (Daybreak, Mythos, Gemini 3.8 Flash Cyber, Fairwind).
- Byte-for-byte tool schemas beyond what the docs name.

**How to read confidence**

- **Confirmed** — first-party page, dated or currently served.
- **Reconciled** — two first-party pages agree, or first-party + the in-repo client agree.
- **Tracker-only** — third-party aggregators (BenchLM, modelcompare). Do not ship an ID from these.
- **Project state** — what v5.2.8 actually sends. Not a claim about the vendor.

Older in-repo notes: `docs/archive/RESEARCH_providers_2026-08-15.md` (15 Aug 2026). This file supersedes that for lineup and price; keep the Aug file for historical tool-calling traps.

---

## Cross-provider matrix (what LocAI can actually ask for)

Absence is first-class. A cell that says "no" must not grow a toggle.

| Capability | xAI | OpenAI | Gemini | Moonshot (Kimi) | Anthropic |
|---|---|---|---|---|---|
| Chat text | yes — Chat Completions **and** Responses | yes — both; some models Responses-only (Codex) | yes — `generateContent` / stream | yes — Chat Completions; **docs now also list Responses + Anthropic Messages** | yes — Messages API only |
| Streaming SSE | yes | yes | yes | yes | yes (typed events, not `choices`) |
| Vision in | yes (text models) | yes (current GPT-5.6 family) | yes (native multimodal) | yes on K3 (base64 image; video via `ms://file-id`; **no public image URLs**) | yes (base64 source; URL images must be fetched first) |
| Image **out** (dedicated) | Imagine API | Images API (`gpt-image-2` …) | Nano Banana / Imagen family | **no** | **no** |
| Video out | Imagine video | no first-party video gen in the current GPT catalog LocAI uses | Veo / Omni (preview) | no | no |
| Hosted web search | `web_search` on Responses | `web_search` on Responses | `google_search` grounding | `$web_search` echo tool — **vendor says do not use in production right now** | `web_search_20250305` |
| Read a named URL | no dedicated tool (search can browse) | no dedicated `web_fetch` in current OpenAI tool list | `url_context` | official `fetch` Formula tool exists; LocAI does not wire it | `web_fetch_20250910` |
| X / Twitter search | `x_search` | no | no | no | no |
| Hosted code sandbox | `code_interpreter` / `code_execution` | `code_interpreter` + container | `code_execution` | official `code-runner` / `quickjs` Formula tools exist; LocAI does not wire them | `code_execution_20250825` |
| Hosted image tool in chat | `image_generation` | `image_generation` | image models are separate endpoints | no | no |
| File / RAG search | `collections_search` / `file_search` + `attachment_search` | `file_search` (vector store) | `file_search` (File Search store) | Files API exists (`/v1/files`) | Files API exists; not wired as hosted search in LocAI |
| Computer / browser use | no in current xAI tool list | `computer_use` on GPT-5.6 | `gemini-2.5-computer-use-preview-…` | no | `computer_toolset` / `browser_toolset` |
| Remote MCP | yes (Responses) | yes (Responses) | not the same shape | not in LocAI | yes (`mcp_servers` + beta header) |
| Function / client tools | yes | yes — **not** with `reasoning_effort` on Chat Completions | yes | yes (OpenAI function shape) | yes (`input_schema`) |
| Structured JSON | yes | yes | yes | yes (`json_schema` + `strict`) | yes |
| Prompt cache billing | yes (recommend `prompt_cache_key`) | yes (cached input column) | yes (context cache) | yes on K3 (auto when prior prompt > 256 tokens) | yes (5m / 1h write + hit) |
| Batch API | yes | yes | yes | yes | yes (50% off) |
| Voice / realtime | Voice API (TTS, STT, STS) | Realtime + TTS + transcribe | Live / TTS / transcribe models | no in LocAI scope | no image/video/voice gen |

LocAI UI surfaces that exist today: xAI chat/code/imagine; GPT chat/code/image; Gemini chat/image; Kimi chat/projects (no generate); Claude chat/code/projects (no generate); Compare; Forge; unComfy.

---

## 1. xAI (Grok)

Official: [docs.x.ai](https://docs.x.ai/overview.md) · [models](https://docs.x.ai/developers/models) · [pricing](https://docs.x.ai/developers/pricing) · [tools](https://docs.x.ai/developers/tools/overview)

Base in LocAI: Vite `/v1` → `https://api.x.ai` (no prefix rewrite). Imagine CDN: `/imgen` → `imgen.x.ai`, `/xai-cdn` → `vidgen.x.ai`. Management: `/mgmt` → `management-api.x.ai`.

Auth: `Authorization: Bearer <key>`.

### 1.1 Text models (confirmed, official pricing page 2 Sep 2026)

Long-context rule: once the **prompt** crosses **200k tokens**, the **entire request** bills at the long-context rate.

| Model ID | Context | Input / cached / output below 200k | Same at ≥200k prompt | Notes |
|---|---|---|---|---|
| `grok-4.6` | 500k | $2.00 / $0.50 / $6.00 | $4.00 / $1.00 / $12.00 | Current flagship. Knowledge cutoff 1 Feb 2026. Text + image in, text out. Reasoning: low / medium / high (**default**) / xhigh. Responses + Chat Completions. |
| `grok-4.5` | 500k | $2.00 / $0.30 / $6.00 | $4.00 / $0.60 / $12.00 | Still listed. Same modalities. |
| `grok-4.3` | 1M | $1.25 / $0.20 / $2.50 | $2.50 / $0.40 / $5.00 | Fast / cheap relative to 4.6. |
| `grok-4.20-0309-reasoning` | 1M | $1.25 / $0.20 / $2.50 | $2.50 / $0.40 / $5.00 | Dated SKU. |
| `grok-4.20-0309-non-reasoning` | 1M | same | same | Dated SKU. |
| `grok-4.20-multi-agent-0309` | 1M | same | same | Multi-agent SKU. |
| `grok-build-0.1` | 256k | $1.00 / $0.20 / $2.00 | $2.00 / $0.40 / $4.00 | Coding / Grok Build. Public beta. Text + image in. |

Grok 4.6 details (confirmed, xAI Grok 4.6 page): no text output cap listed; set `prompt_cache_key` (Responses) or `x-grok-conv-id` (Chat Completions) or cache misses become the normal case.

**Retirement (confirmed, May 15 2026 page):** `grok-4-1-fast-*`, `grok-4-fast-*`, `grok-4-0709`, `grok-code-fast-1`, `grok-3`, `grok-imagine-image-pro` redirect to `grok-4.3` (or Imagine quality) and **bill at 4.3 prices**. Do not keep those slugs in a picker as if they were cheap.

### 1.2 Imagine / Voice (confirmed)

| Model ID | What | List price |
|---|---|---|
| `grok-imagine-image-2.0` | t2i / i2i | input $0.01/img; out $0.04–$0.08/img by 1K/2K × low/medium |
| `grok-imagine-image` | t2i / i2i | input $0.002/img; out $0.02/img (1K or 2K) |
| `grok-imagine-image-quality` | t2i / i2i | input $0.01/img; out $0.05 (1K) / $0.07 (2K) |
| `grok-imagine-video-1.5` | t/i/audio → video | in $0.01/img; out $0.08 / $0.14 / $0.25 per sec at 480p / 720p / 1080p |
| `grok-imagine-video` | t/i/video → video | in $0.01/sec + $0.002/img; out $0.05 (480p) / $0.07 (720p) per sec |
| `grok-voice-think-fast-2.0` | speech-to-speech | $0.08/min audio + $0.004 text in. `grok-voice-latest` moved here 5 Aug 2026. |
| `grok-voice-think-fast-1.0` | STS | **Deprecated.** $0.05/min. |
| Speech-to-text | REST / stream | $0.10/hr / $0.20/hr |
| Text-to-speech | chars | $15 / 1M chars |

LocAI Imagine client: `src/utils/api.ts` — `/v1/images/generations`, `/edits`, `/v1/videos/generations|edits|extensions`, poll `/v1/videos/{request_id}`.

### 1.3 Tools (confirmed)

Server-side, billed as tokens **plus** invocation:

| Tool | Wire name | $ / 1k calls |
|---|---|---|
| Web search | `web_search` | $5 |
| X search | `x_search` | $5 |
| Code | `code_execution` **or** `code_interpreter` | $5 |
| Image gen in-chat | `image_generation` | Imagine rates |
| File attachments | `attachment_search` | $10 |
| Collections / RAG | `collections_search` / `file_search` | $2.50 |
| View image from search | `view_image` | token-only |
| View X video | `view_x_video` | token-only |
| Remote MCP | per-server name | token-only (no invocation fee) |

All tool names work on **Responses**. gRPC/Python SDK does not take `code_interpreter` / `file_search` under those names.

Custom function calling is separate and client-side.

### 1.4 Endpoints LocAI uses vs docs

- Docs treat **Responses** as the current text API; Chat Completions still exists.
- LocAI: hosted tools / MCP / (client tools + effort) → `POST /v1/responses`. Plain chat → `POST /v1/chat/completions`.
- Live Search (`search_parameters` on completions) is retired (410). Do not revive it.

### 1.5 Project drift (xAI, v5.2.8)

- `calculateChatCost` in `api.ts` still prices `grok-4.5`, `grok-4.3`, `grok-4.20`, `grok-build-0.1`, `grok-code-fast-1`. Missing `grok-4.6` as a first-class row (falls through to $1.25/$2.50 — **undercharges 4.6**).
- No cached-input column in that helper. Long chats will read high.
- `grok-code-fast-1` is retired/redirected as of 15 May 2026.
- Collections search / attachment_search / view_image / view_x_video are **not** in `toolCapabilities.ts`.
- Voice API is not a LocAI space.

---

## 2. OpenAI (GPT)

Official: [developers.openai.com/api/docs/models](https://developers.openai.com/api/docs/models) · [openai.com/api/pricing](https://openai.com/api/pricing) · Responses is not priced separately (tokens at the model rate).

Base in LocAI: `/openai` → `https://api.openai.com` (strip prefix). Auth: `Authorization: Bearer`.

### 2.1 Current flagship text (confirmed, models page)

All three: text + image in, text out; context **1.05M**; max out **128k**; cutoff **16 Feb 2026**; reasoning `none | low | medium | high | xhigh | max`; tools listed: Functions, Web search, File search, Computer use; endpoints Chat Completions + Responses + Batch.

| Model ID | Alias | Input / cached / output per 1M |
|---|---|---|
| `gpt-5.6-sol` | `gpt-5.6` | **$4 / $0.40 / $20** (promo from 21 Aug 2026 through at least 21 Nov 2026; was $5/$0.50/$30) |
| `gpt-5.6-terra` | — | **$2 / $0.20 / $12** (permanent cut 30 Jul 2026; was $2.50/$0.25/$15) |
| `gpt-5.6-luna` | — | **$0.20 / $0.02 / $1.20** (permanent cut 30 Jul 2026; was $1/$0.10/$6) |

Third-party pages still show the pre-cut Terra/Luna numbers. Trust the models page + the 21 Aug community pricing post.

Still listed around the family (tracker + older pricing tables; confirm on `/v1/models` before offering): `gpt-5.5`, `gpt-5.5-pro`, `gpt-5.4`, `gpt-5.4-mini`, `gpt-5.4-nano`, Codex line (`gpt-5.2-codex`, `gpt-5.1-codex*`, `gpt-5.3-codex`), o-series leftovers. Several 4o / o-mini rows have sunset dates on aggregator pages — do not hardcode them.

Specialized (not for LocAI chat unless a key lists them): `GPT-5.6 Cyber` / Daybreak (authorized cyber only).

### 2.2 Image / realtime / speech (confirmed catalog names)

- Image: `gpt-image-2` (current), plus `gpt-image-1.5`, `gpt-image-1-mini`, `gpt-image-1` in LocAI's fallback curator.
- Realtime: `gpt-realtime-2.1`, `gpt-realtime-2.1-mini`, `gpt-realtime-2`, `gpt-realtime-translate`, `gpt-realtime-1.5`. `GPT-Realtime Mini` deprecated.
- TTS: `gpt-4o-mini-tts`.
- Transcribe: `gpt-transcribe`, `gpt-live-transcribe`, `gpt-realtime-whisper`, `gpt-4o-transcribe`, `gpt-4o-mini-transcribe`.

LocAI image path: `openaiGenerateImage` → `POST /openai/v1/images/generations`. Size rule for `gpt-image-2`: `WxH`, both ÷16, ratio between 1:3 and 3:1, max edge 3840 (`validateImageSize`).

### 2.3 Built-in tools + extra fees (confirmed pricing page)

| Tool | Extra fee | Notes |
|---|---|---|
| Web search | **$10 / 1k calls** + search-content tokens at model rates | Responses |
| File search storage | $0.10 / GB / day (1 GB free) | |
| File search call | $2.50 / 1k calls | Responses only |
| Code interpreter | **per container**: 1 GB $0.03, 4 GB $0.12, 16 GB $0.48, 64 GB $1.92 | LocAI sends `{ type: 'code_interpreter', container: { type: 'auto' } }` |
| Computer use | listed as a supported tool on GPT-5.6 | Wired v5.2.8.1 as HITL (`{type:'computer'}` + screenshot/skip card). GPT-5.6 family only; not on mini/codex. |
| Image generation tool | billed as image model usage | wired on Responses |

Function tools + `reasoning_effort` together are **rejected on Chat Completions** for gpt-5.6-terra (observed in-app, v5.2.7.2). Responses accepts both. LocAI now routes that combination to Responses.

Codex models are Responses-only.

### 2.4 Project drift (OpenAI, v5.2.8)

`OPENAI_CHAT_PRICING` / fallback sublabels still use **pre-cut** Sol $5/$30, Terra $2.50/$15, Luna $1/$6. Estimates will read high until that table is updated. Do not treat those numbers as current.

`fileSearch` is in `toolCapabilities` but needs a vector store ID (`requiresConfig`). Computer use is documented by OpenAI and absent from the registry.

Chat Completions path rewrites `max_tokens` → `max_completion_tokens` and sets `stream_options.include_usage` whenever `apiBase` is set (GPT and Kimi). That is correct for current OpenAI reasoning models.

---

## 3. Google DeepMind (Gemini API)

Official: [ai.google.dev/gemini-api/docs/models](https://ai.google.dev/gemini-api/docs/models) · [pricing](https://ai.google.dev/gemini-api/docs/pricing)

Base in LocAI: `/gemini` → `https://generativelanguage.googleapis.com`. Auth: `x-goog-api-key` header (query-string key was removed after it leaked into the Vite log).

This is the **Gemini Developer API**, not Vertex.

### 3.1 Language models (confirmed models page, 2 Sep 2026)

Gemini **3.8 Flash** shipped **2 Sep 2026**. Cookbook default flipped to it the same day.

| Model ID | Status | Role |
|---|---|---|
| `gemini-3.8-flash` | Stable, **new** | Current Flash workhorse. Agentic / SWE. Same **intro** price as 3.7 Flash. |
| `gemini-3.7-flash` | Stable | Previous workhorse. |
| `gemini-3.6-flash` | Stable | Speed / everyday agents. |
| `gemini-3.5-flash` | Stable (legacy in the 3.x line) | High-throughput. |
| `gemini-3.5-flash-lite` | Stable | Cheapest 3.5. |
| `gemini-3.1-flash-lite` | Stable | Low-cost. |
| `gemini-3.1-pro-preview` | Preview | Pro-class. Long-context price tiers at 200k. |
| `gemini-3-flash-preview` | Preview | |
| `gemini-2.5-pro` / `gemini-2.5-flash` / `gemini-2.5-flash-lite` | Stable | Previous generation, still listed. |
| `gemini-2.0-flash` | **Shut down** | Do not call. |

Most Gemini language models: text + image + audio + video in.

### 3.2 Generative media (confirmed)

| ID | Product name | Role |
|---|---|---|
| `gemini-3.1-flash-image` | Nano Banana 2 | Efficient image gen/edit |
| `gemini-3.1-flash-lite-image` | Nano Banana 2 Lite | Fast / cheap image |
| `gemini-3-pro-image` | Nano Banana Pro | 4K / layout / text-in-image |
| `gemini-2.5-flash-image` | Nano Banana | Previous native image |
| `veo-3.1-generate-preview` | Veo 3.1 | Cinematic video + synced audio |
| `veo-3.1-lite-generate-preview` | Veo 3.1 Lite | Efficient video |
| `gemini-omni-1.1-flash` | Omni Flash | Video gen/edit + native audio |
| `imagen-4.0-generate` | Imagen 4 | **Deprecated** |

### 3.3 Agent / specialist endpoints (preview; entitlement varies)

`gemini-2.5-computer-use-preview-10-2025`, `deep-research-preview-04-2026`, `deep-research-max-preview-04-2026`, `antigravity-preview-05-2026`, live/TTS/transcribe/translate models, `gemini-embedding-2-preview`, robotics previews.

`gemini-3.8-flash-cyber` exists via the Fairwind program — not a self-serve LocAI default.

### 3.4 Pricing (confirmed pricing page; paid standard tier)

3.8 / 3.7 Flash **introductory** paid: **$0.75 in / $3.75 out** per 1M. Intro expires **31 Dec 2026**; from **1 Jan 2027** those Flash rows go to **$1.50 / $7.50**.

Other paid-standard anchors (approx., confirm on the live pricing page before quoting):

| Model | Input / output per 1M (paid standard) |
|---|---|
| `gemini-3.5-flash` | $1.50 / $9.00 |
| `gemini-3.5-flash-lite` | $0.30 / $2.50 |
| `gemini-3.1-flash-lite` | $0.25 / $1.50 (audio input higher) |
| `gemini-3.1-pro-preview` | $2 / $12 (≤200k); $4 / $18 (>200k) |
| `gemini-2.5-pro` | $1.25 / $10 |
| `gemini-2.5-flash` | $0.30 / $2.50 |

Tools:

- **Google Search grounding (Gemini 3):** 5,000 free search requests / month shared across Gemini models, then **$14 / 1,000**.
- Maps grounding: similar free bucket, then ~$14–$25 / 1,000 grounded prompts depending on model class (page lists both).
- **Code execution:** no separate fee; tokens only.
- Deep Research agents: all intermediate tokens at list rates.

Batch / Flex commonly 50% of standard. Priority is a premium multiplier.

### 3.5 Tools LocAI wires vs docs

Registry (`toolCapabilities.ts`): `google_search`, `code_execution`, `url_context`, `file_search` (needs a store).

Not wired: Maps grounding, computer-use model, Deep Research / Antigravity agents, Live audio.

Gemini chat already has a **one-shot retry** on socket hang-up / 429 / 500 / 503. GPT and Claude do not share that helper.

---

## 4. Moonshot (Kimi)

Official: [platform.kimi.ai/docs/api/overview](https://platform.kimi.ai/docs/api/overview) · [K3 quickstart](https://platform.kimi.ai/docs/guide/kimi-k3-quickstart) · [official tools](https://platform.kimi.ai/docs/guide/use-official-tools)

**International base:** `https://api.moonshot.ai`  
**CN base:** `https://api.moonshot.cn`  
LocAI proxy: `/kimi` → `https://api.moonshot.ai`.

Auth: `Authorization: Bearer $MOONSHOT_API_KEY`.

### 4.1 Protocols (confirmed — this changed since the Aug research)

Moonshot now documents **three** dialects:

| Dialect | base_url | Endpoint |
|---|---|---|
| OpenAI Chat Completions | `https://api.moonshot.ai/v1` | `/chat/completions` |
| **OpenAI Responses** | same `/v1` | **`/responses`** |
| Anthropic Messages | `https://api.moonshot.ai/anthropic` | `/messages` |

Also: `/v1/models`, token estimate, **balance** (`/v1/users/me/balance`), Files, Batches.

v5.2.8 still treats Kimi as **Responses-less** (`dialectHasResponses = !isKimiBase`). That was true when the transport was written. It is **no longer true in the vendor docs**. Using it would be a product decision, not a capability invention — but the comment "Moonshot has none" is stale.

### 4.2 Models (confirmed + reconciled)

| Model ID | Context | Input / cached / output per 1M | Notes |
|---|---|---|---|
| `kimi-k3` | **1M** | **$3.00 / $0.30 / $15.00** | Flagship, 2.8T, always-on thinking. `reasoning_effort`: **`low` / `high` / `max` only** (default `max`). No `none`, no `medium`. Temperature fixed at **1.0**. Vision: base64 images; video via `ms://file-id`; **no public URLs**. Cache auto-on when previous prompt > 256 tokens. Needs a ≥$1 top-up to unlock. |
| `kimi-k2.6` | 256k | $0.95 / (cache ~$0.16 tracker) / $4.00 | General + thinking/non-thinking. |
| `kimi-k2.7-code` | 256k | $0.95 / $4.00 | Coding twin, same price. |
| `kimi-k2.7-code-highspeed` | 256k | same class (confirm live) | Speed SKU named in quickstart. |
| `kimi-k2.5` | 256k | $0.60 / $3.00 | Value tier. **moonshot-v1 series + k2.5 close to new users and sunset 31 Aug 2026** (Promptfoo + platform notes). Do not add them for a new key. |

LocAI `KIMI_PRICING` already has K3 $3/$15 and K2.6 / K2.7-code $0.95/$4. Cache-hit is not modelled; estimate assumes miss.

### 4.3 Official hosted tools (confirmed)

Platform "Formula" tools (most free for a limited time except web-search): `convert`, `web-search`, `rethink`, `random-choice`, `mew`, `memory`, `excel`, `date`, `base64`, `fetch`, `quickjs`, `code-runner`.

**Web search is being updated and is not recommended for production.** LocAI already hides that toggle in the Kimi space for this reason. Keep it hidden until Moonshot says otherwise.

K3 also supports ordinary function calling (`tool_choice`, parallel calls) and structured output.

### 4.4 Project drift (Kimi, v5.2.8)

- Transport is Chat Completions only. Docs now offer Responses.
- Only `$web_search` is in the tool registry (echo execution). `fetch` / `code-runner` / platform `memory` are unwired — and must stay unwired until there is a request builder, per C9.
- Effort mapping in `sendChatMessage` already remaps OpenAI `medium`→`high` and `extra`→`max` for `kimi-*`. Good.
- Temperature registry already locks K3 at 1.

---

## 5. Anthropic (Claude)

Official: [platform.claude.com models overview](https://platform.claude.com/docs/en/about-claude/models/overview) · [pricing](https://platform.claude.com/docs/en/about-claude/pricing) · [claude.com/platform/api](https://claude.com/platform/api)

Base in LocAI: `/anthropic` → `https://api.anthropic.com`. Auth: `x-api-key` + `anthropic-version: 2023-06-01`. Extra features use `anthropic-beta`.

Claude is **not** OpenAI-shaped. System prompt is top-level. `max_tokens` is required. Stream events are `content_block_delta` / `message_delta`. Usage splits across `message_start` and `message_delta`.

### 5.1 Current self-serve lineup (confirmed)

IDs as LocAI and current docs use them (hyphens, not dots):

| Model ID | Context | Max out | Input / cache-read / output per 1M | Thinking | Effort | Cutoff |
|---|---|---|---|---|---|---|
| `claude-fable-5-1` | **1M** (official overview) | 128k | $10 / **$0.25** / $50 | Adaptive, **always on**. Omit `thinking` entirely — `enabled` and `disabled` both 400. | default high | Jun 2026 |
| `claude-fable-5` | 1M official | 128k | $10 / $1.00 / $50 | same always-on family | high | |
| `claude-opus-5` | 1M | 128k | $5 / $0.50 / $25 | Adaptive. `disabled` only if effort is high or below; xhigh/max + disabled = 400. No `enabled`+budget on 5-series. | default high | May 2026 |
| `claude-sonnet-5` | 1M | 128k | **$2 / $0.20 / $10** | Adaptive. $2/$10 intro made **permanent** 10 Aug 2026 (did **not** jump to $3/$15 on 1 Sep). | default high | Jan 2026 |
| `claude-haiku-4-5-20251001` | **200k** | 64k | $1 / $0.10 / $5 | Extended thinking (budget form), not adaptive. | — | Feb 2025 / Jul 2025 depending on page |

Aliases exist (`claude-sonnet-5`, `claude-haiku-4-5`, …). Prefer the id `/v1/models` returns.

Limited: `claude-mythos-5` / `5.1` (Project Glasswing). Same Fable-tier price. Not a LocAI default.

Older 4.x still on many keys:

| Family | Input / output | Notes |
|---|---|---|
| Opus 4.8 / 4.7 / 4.6 / 4.5 | **$5 / $25** on current pricing page for 4.5–4.8 | LocAI table still prices several 4.x Opus rows at **$15/$75** (the 4.0/4.1 retired tier). **Audit this before trusting the Claude ledger on a 4.8 pick.** |
| Sonnet 4.6 / 4.5 | $3 / $15 | Matches LocAI. |
| Opus 4 / 4.1 | $15 / $75 | Retired on first-party; partners only. |

Cache writes: 5-minute write = 1.25× input; 1-hour write = 2× input. Fable/Mythos **5.1** cache **hits** are 0.025× ($0.25), not 0.1×.

Batch = 50% off. Fast mode (Opus 5 / 4.8 only): 2× token price, first-party API only. US-only inference: 1.1×.

Retirement floors (overview): Fable 5.1 not before 1 Sep 2027; Opus 5 not before 24 Jul 2027; Sonnet 5 not before 30 Jun 2027; Haiku 4.5 not before 15 Oct 2026.

### 5.2 Tools Anthropic actually sells (confirmed pricing page)

| Tool | Wire / notes | Extra fee |
|---|---|---|
| Web search | `web_search_20250305` (LocAI) — pricing page also mentions a newer `web_search_20260209` | **$10 / 1k searches** + tokens. Failed search is free. |
| Web fetch | `web_fetch_20250910` in LocAI; pricing mentions `web_fetch_20260209` | **No invocation fee**; fetched bytes bill as input. Cap with `max_content_tokens`. |
| Code execution | `code_execution_20250825` in LocAI | Free when paired with the newer web tools; otherwise container-hours after 1,550 free hours/org/month at $0.05/hr. |
| Memory | `memory_20250818` | Wired in LocAI as a client-shaped Anthropic tool. |
| Computer use | `computer_toolset_20260801` | ~4,500 extra input tokens for the toolset. Wired v5.2.8.1 as HITL (card + screenshot), not a desktop takeover. |
| Browser use | `browser_toolset_20260801` | ~6,600 extra input tokens. Wired v5.2.8.1 as HITL, same loop. |
| Text editor | `text_editor_20250429` | ~700 extra input tokens. Not wired. |
| MCP | `mcp_servers` + beta `mcp-client-2025-04-04` | Wired. |

LocAI also sends betas `web-fetch-2025-09-10` and `code-execution-2025-08-25` when those toggles are on.

**There is no Anthropic image or video generation endpoint.** Spaces registry is correct to give Claude no Generate group.

### 5.3 Project drift (Claude, v5.2.8)

- Fallback catalogue lists Fable 5 / 5.1 at **200k** context. Official overview is **1M**. Helper line will undersell context.
- Thinking/effort matrix in `sendClaudeMessage` matches current troubleshooting rules (omit field on Fable; no budget form on 5-series; Opus 5 cannot disable thinking at xhigh/max). That wiring looks current.
- Tool type strings are dated (`web_search_20250305`, `web_fetch_20250910`, `code_execution_20250825`). Pricing page already names February 2026 revisions. If a 400 ever says unknown tool type, bump the dated suffix — do not guess it in this pass.
- `CLAUDE_CACHE_READ_MULTIPLIER = 0.1` is wrong for Fable 5.1 (0.025).
- Opus 4.5–4.8 pricing in `CLAUDE_PRICING` may be a full generation off ($15/$75 vs $5/$25). Flag for the audit; do not silently "fix" mid-research.

---

## 6. Endpoint + header cheat sheet (what a LocAI request must look like)

| Provider | Dev path | Upstream | Auth header | Chat endpoint LocAI uses | Tools endpoint |
|---|---|---|---|---|---|
| xAI | `/v1/...` | `https://api.x.ai` | `Authorization: Bearer` | `/v1/chat/completions` or `/v1/responses` | Responses `tools: [{type}]` |
| OpenAI | `/openai/...` | `https://api.openai.com` | `Authorization: Bearer` | same two, prefix stripped | same |
| Gemini | `/gemini/...` | `https://generativelanguage.googleapis.com` | `x-goog-api-key` | Gemini generateContent | `tools` / `googleSearch` etc. in Gemini body |
| Kimi | `/kimi/...` | `https://api.moonshot.ai` | `Authorization: Bearer` | `/v1/chat/completions` only (today) | `$web_search` builtin_function + client functions |
| Claude | `/anthropic/...` | `https://api.anthropic.com` | `x-api-key` + `anthropic-version` | `/v1/messages` only | `tools` array, Anthropic types |

Vite common proxy flags (all cloud routes): `changeOrigin: true`, `secure: true`, `https.Agent({ keepAlive: false, maxSockets: 64 })`, header `Connection: close`, timeouts 600s. Anthropic **additionally** strips `Origin` and `Referer` on the way out. OpenAI / Kimi / Gemini / xAI do **not**.

---

## 7. GPT + Claude 502 Bad Gateway — wiring pass (v5.2.8)

Asked first, before the rest of the product audit.

### 7.1 What a 502 means in this app

A provider validation failure is almost always **400** with a JSON `error.message`. Rate limits are **429**. Auth is **401/403**.

**502/504 on a path that begins `/openai` or `/anthropic` is the local Vite proxy saying it did not get a usable upstream response.** The comment already in `sendChatMessage` (chat/completions branch) says this in those words. The Gemini 502s earlier in the 5.2 line were the same class: Vite log `Error: socket hang up`, UI status 502.

v5.2.8 **rolled back** a pooled keep-alive agent that 5.2.7.6 had added to "fix" multi-provider hang-ups. The rollback comment in `vite.config.ts` is explicit: those failures coincided with a network outage Ty confirmed, and the new agent had never served a healthy request. Current agent is `keepAlive: false` + `Connection: close` — the historical working config.

### 7.2 Exact paths that fire for the two spaces

**GPT chat / code (tools or Codex or client-tools+effort):**

1. Page calls `sendChatMessage` with `apiBase: '/openai'`.
2. Resolver sets `useResponses = true`.
3. `POST /openai/v1/responses` → proxy rewrite → `https://api.openai.com/v1/responses`.
4. Headers: `Content-Type`, `Authorization`. **Origin/Referer are not stripped.**
5. On `!res.ok`, the Responses branch says `OpenAI rejected the Responses request (502)` and dumps the body. It does **not** use the "local dev proxy could not reach…" sentence. That sentence exists only on the chat/completions error path.

**GPT plain chat (no hosted tools, no MCP, no client-tools+effort, non-Codex):**

- `POST /openai/v1/chat/completions` with `max_completion_tokens` + `stream_options.include_usage`.
- 502 here **does** get the local-proxy wording — unless the empty body still parses as something else.

**Claude chat / code:**

1. `sendClaudeMessage` → `POST /anthropic/v1/messages`.
2. Headers: `content-type`, `x-api-key`, `anthropic-version`, optional `anthropic-beta`.
3. Proxy strips Origin/Referer (needed; Anthropic is picky about browser-looking requests).
4. On `!res.ok`, message is `Claude 502` plus whatever body text survived. **No retry. No "this is the proxy" translation.**

Neither GPT Responses nor Claude has Gemini's single hang-up retry.

### 7.3 What is unlikely

- Wrong model id or thinking field. Those 400.
- Missing `anthropic-version`. That 400s or 401s.
- Crossing an xAI-only tool onto GPT/Claude. The registry drops unknown tools; it does not send `x_search` to OpenAI.
- Anthropic CORS from the browser. The request never goes to `api.anthropic.com` from the page; it goes to `/anthropic` on localhost.

### 7.4 What is likely (ranked, not proven)

1. **Shared proxy / shared network.** Both providers 502-ing together is the same signature as the outage that produced 5.2.7.6. First look at the **Vite terminal**, not the vendor status page. `socket hang up`, `ECONNRESET`, `ETIMEDOUT` = this machine never finished the tunnel. An upstream JSON body inside the 502 is the rare case where OpenAI/Anthropic's own gateway failed.
2. **Streaming + `Connection: close`.** Both failing calls are long SSE streams. The common agent forces connection close. That is stable most days and brittle on a flaky path or a middlebox that hates half-closed streams. Revisit only with a repro on a healthy network — Ty already stopped a theory-driven proxy rewrite.
3. **Large body.** Claude turns with thinking + tools + base64 images are fat. GPT Responses with images converted to `input_image` are fat. The Imagine path already documents hang-up on `b64_json`. Same socket, same agent.
4. **GPT-only extra:** forwarded `Origin: http://localhost:5173` on `/openai`. Unlikely to be the Claude twin, so it does not explain "both." Worth a control later (strip Origin on `/openai` the way `/anthropic` already does) if GPT 502s **alone**.
5. **Stale dev server.** New proxy routes need a restart. `/openai` and `/anthropic` are not new in 5.2.8, so this is only relevant after a config edit or a first unpack.

### 7.5 What to capture on the next reproduction (no code this pass)

From the UI: exact status text (`Claude 502` vs `OpenAI rejected the Responses request (502)` vs the local-proxy sentence). That tells us which of the three error branches fired.

From the Vite terminal: one error line per attempt (`hang up` / `ECONNRESET` / upstream status).

Control tests, in this order:

1. Account → Test / models list on **both** keys (`GET /openai/v1/models`, `GET /anthropic/v1/models`). If those 502 too, it is the tunnel, not the chat body.
2. Same prompt, **no tools, no attachments, thinking off / effort low**, short max tokens. If that works, the socket is dying on size or duration.
3. Same prompt on **xAI and Kimi** in the same minute. If they 502 too, stop looking at Claude/GPT schemas.
4. Whether Gemini still retries through it (it might hide a single blip).

Do not change `vite.config.ts` on a theory. The last time that happened it was wrong.

---

## 8. Audit backlog for the next pass (not done this turn)

Product-state vs this research. Items only — no silent scope cut, no mid-research rework.

**Prices / labels**

- A1. OpenAI Sol/Terra/Luna list prices in `openai.ts`.
- A2. xAI `calculateChatCost` missing `grok-4.6` and cache tiers.
- A3. Claude Opus 4.5–4.8 rows at $15/$75 vs official $5/$25.
- A4. Fable 5.1 cache-hit multiplier 0.1 vs 0.025.
- A5. Fable fallback context 200k vs official 1M.

**Catalog**

- A6. Offer `gemini-3.8-flash` when the live list contains it (do not hardcode if the curator is live-first).
- A7. Drop retired xAI slugs from any fallback that still names `grok-code-fast-1` as current.
- A8. Confirm K2.5 / moonshot-v1 sunset against Ty's key rather than a third-party note.

**Capabilities the vendors added that LocAI must not pretend to have**

- A9. Kimi Responses + Anthropic-Messages compatibility — decide, then wire or document the "no."
- A10. OpenAI `computer_use`; Anthropic computer/browser/text-editor; Gemini Maps / computer-use model / Veo in the Gemini space.
- A11. xAI collections / attachment search.
- A12. Dated Anthropic tool suffixes vs Feb 2026 names.

**502 / transport**

- A13. Shared 502 wording + optional single hang-up retry on GPT Responses and Claude, matching Gemini's **narrow** policy (not a proxy rewrite).
- A14. Origin strip on `/openai` as a GPT-only control if A13 is not enough.

**Docs**

- A15. Replace the 15 Aug research pointer in `toolCapabilities.ts` with this file once the audit lands.

---

## 9. Sources

First-party (use these):

- xAI overview, models, pricing, tools overview, May 15 2026 retirement, Grok 4.6 page.
- OpenAI models, compare-models, API pricing, 30 Jul 2026 Terra/Luna cut, 21 Aug 2026 Sol promo post.
- Gemini models, Gemini pricing, 2 Sep 2026 3.8 Flash announcement, Gemini cookbook commit the same day.
- Kimi API overview, K3 quickstart, official tools guide.
- Anthropic models overview, pricing, platform API pricing cards, Sonnet 5 announcement (permanent $2/$10).

Secondary (prices/IDs cross-checked only): BenchLM provider pricing pages dated 2 Sep 2026, modelcompare.dev, aipricing.guru. Never the source of a model id shipped to a picker.
