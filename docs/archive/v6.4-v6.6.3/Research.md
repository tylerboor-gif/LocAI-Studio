# LocAI provider research — v6.2 reconciliation, 8 September 2026

The v5.4.1 research below is retained as historical audit context. **Current build truth is `V6_2_PROVIDER_TRUTH.md`**, reconciled 8 Sep 2026 against official xAI, OpenAI, Google, Kimi and Anthropic documentation and the v6.2 executable request paths.

Key corrections since the older snapshot:

- xAI long-context pricing is now wired in the active request path; provider `usage.cost_in_usd_ticks` is preferred postflight when available. TTS is $15/M characters, not $4.20/M.
- OpenAI long-context billing (>272k input) is wired for the 1.05M-context families LocAI offers (GPT-6 Astra, GPT-5.6 Sol/Terra/Luna, GPT-5.5 and GPT-5.4). Provider-reported cached-token counts use current cached-input rates postflight; preflight remains conservatively cache-miss priced. GPT Image 2 and GPT-5.4 Mini rates were refreshed.
- Gemini 3.8 Flash introductory pricing is confirmed at $0.75/M input + $3.75/M output through 31 Dec 2026; Gemini 3.1 Flash-Lite is $0.25/$1.50. Veo 3.1 is per generated second, not flat per request.
- Kimi current fallback includes `kimi-k2.7-code-highspeed`; retired K2.5/moonshot-v1 IDs stay excluded. K3/K2.7 Code/K2.6 reported cache hits use current discounted cache-input rates postflight, and `$web_search` carries its separate $0.005/executed-search service fee into the traced continuation.
- Anthropic Web Search service usage is now bounded/accounted instead of living outside the turn ceiling.
- Hub is shipped. Ollama is a local Diagnostics/test resource in v6.2.

**Pricing docs are dated evidence, not executable law.** Final runtime behavior and current official provider contract outrank stale prose; update both the registry/sender and this research when they drift.

---

# LocAI provider research — 6 September 2026

Compiled 6 Sep 2026 (JST) against official first-party docs as they stood on **5–6 Sep 2026**. Project snapshot audited: **LocAI Studio v5.4.1** (`artifacts/LocAI-studio_v5_4_1.zip`).

This file supersedes the 3 Sep 2026 research compiled against **v5.2.8**. That snapshot is now two minor versions and several tool/model drops behind the running app. Live `/v1/models` (or the provider equivalent) remains the authority for IDs the user's key can actually call. Pricing here is list price from vendor pages; the app's spend ledger is an estimate unless the provider returns usage the app already reads.

**What was verified**

- Official model / pricing / tools pages for xAI, OpenAI, Gemini Developer API, Moonshot/Kimi, and Anthropic (6 Sep 2026).
- v5.4.1 wire: `CHAT_MODELS` in `src/types.ts`; fallback + curator lists in `openai.ts`, `gemini.ts`, `kimi.ts`, `anthropic.ts`; `toolCapabilities.ts`; `modelCapabilities.ts`; `imageCapabilities.ts`; `videoCapabilities.ts`; `appTools.ts`; `api.ts` (`sendChatViaResponses` / Imagine + OpenAI Images); `projectChat.ts`; `spaces.ts`.
- No live provider calls were made in this pass. Entitlement to preview / cyber / Mythos / limited SKUs is key-dependent.

**How to read confidence**

- **Confirmed** — first-party page, currently served.
- **Reconciled** — first-party page and the in-repo client agree.
- **Project state** — what v5.4.1 actually sends or offers. Not a claim about the vendor.
- **Tracker-only** — third-party aggregators. Do not ship an ID from these.

---

## Cross-provider matrix (vendor can do vs LocAI offers)

Absence is first-class. A cell that says "vendor yes / LocAI no" is a gap, not a suggestion to invent a toggle before the request is built.

| Capability | xAI | OpenAI | Gemini | Moonshot (Kimi) | Anthropic |
|---|---|---|---|---|---|
| Chat text | yes — Responses + Chat Completions | yes — both; Codex often Responses-first | yes — `generateContent` / stream | yes — Completions; docs also list Responses + Anthropic Messages | yes — Messages API only |
| Streaming SSE | yes | yes | yes | yes | yes (typed events) |
| Vision in | yes (jpg/png, 20MiB, no count cap) | yes (current GPT-5.6 / GPT-6) | yes (native multimodal) | yes on K3 and K2.6 | yes (base64; URL must be fetched first) |
| Image **out** (dedicated API) | Imagine API | Images API (`gpt-image-2` …) | Nano Banana / Imagen family | **no** | **no** |
| Image **out** (hosted chat tool) | `image_generation` on Responses | `image_generation` on Responses | image models are separate endpoints | no | no |
| Video out | Imagine video | Sora 2 + Videos API **shut 24 Sep 2026** | Veo 3.1 + **Omni Flash 1.1** | no | no |
| Hosted web search | `web_search` | `web_search` | `google_search` grounding | `$web_search` echo — vendor still flags production use | `web_search_20250305` |
| Read a named URL | no dedicated tool | no first-party `web_fetch` | `url_context` | official `fetch` Formula tool exists; **LocAI does not wire it** | `web_fetch_20250910` |
| X / Twitter search | `x_search` | no | no | no | no |
| Hosted code sandbox | `code_interpreter` / `code_execution` | `code_interpreter` + container; also `shell` on 5.6/6 | `code_execution` | official `code-runner` / `quickjs` Formula tools exist; **LocAI does not wire them** | `code_execution_20250825` |
| File / RAG search | `collections_search` / `file_search` + `attachment_search` — **not in LocAI tool registry** | `file_search` (vector store; needs config) | `file_search` (File Search store; needs config) | Files API exists | Files API exists; not hosted search in LocAI |
| Computer / browser use | no in current xAI tool list | `computer` on GPT-5.6 / GPT-6 (HITL in LocAI) | dedicated `gemini-2.5-computer-use-preview-10-2025` — **not wired** | no | `computer_toolset_20260801` / `browser_toolset_20260801` (HITL) |
| Remote MCP | yes (Responses) | yes (Responses) | not the same shape | not in LocAI | yes |
| Function / client tools | yes | yes — **not** with `reasoning_effort` on Chat Completions | yes (3.x can mix with builtins; 2.x cannot) | yes (OpenAI function shape) | yes (`input_schema`) |
| Structured JSON | yes | yes | yes | yes | yes |
| Voice / realtime | Voice API (TTS, STT, STS) — **no LocAI space** | Realtime + TTS + transcribe — **no LocAI space** | Live / TTS / transcribe — **no LocAI space** | no | no |
| Batch API | yes | yes | yes | yes | yes (50% off) |

LocAI UI surfaces in v6.2: xAI, GPT, Gemini, Kimi and Claude provider spaces; provider-neutral Projects; Compare + Roundtable; Hub; Forge; unComfy. Ollama is a local Diagnostics/test resource, not a provider space.

---

## 1. xAI (Grok)

Official: [docs.x.ai models](https://docs.x.ai/developers/models) · [pricing](https://docs.x.ai/developers/pricing) · [tools overview](https://docs.x.ai/developers/tools/overview) · [May 15 2026 retirement](https://docs.x.ai/developers/migration/may-15-retirement)

Base in LocAI: Vite `/v1` → `https://api.x.ai`. Imagine CDN: `/imgen` → `imgen.x.ai`, `/xai-cdn` → `vidgen.x.ai`. Management: `/mgmt` → `management-api.x.ai`.

Auth: `Authorization: Bearer <key>`.

### 1.1 Text models (confirmed, official pricing page)

Long-context rule: once the **prompt** crosses **200k tokens**, the **entire request** bills at the long-context rate. v6.2 applies this rule at the active xAI request/receipt path and prefers provider-reported actual cost where available.

| Model ID | Context | Input / cached / output below 200k | Same at ≥200k | LocAI v5.4.1 |
|---|---|---|---|---|
| `grok-4.6` | 500k | $2.00 / $0.50 / $6.00 | $4.00 / $1.00 / $12.00 | Chat + Projects. **Not on the Code tab whitelist** (Code is `grok-4.5` + `grok-build-0.1` only). Effort: low / medium / high (default) / xhigh. |
| `grok-4.5` | 500k | $2.00 / $0.30 / $6.00 | $4.00 / $0.60 / $12.00 | Chat, Code, Projects. Effort low/medium/high. |
| `grok-4.3` | 1M | $1.25 / $0.20 / $2.50 | $2.50 / $0.40 / $5.00 | Chat + Projects. Effort low/medium/high. |
| `grok-4.20-0309-reasoning` | 1M | $1.25 / $0.20 / $2.50 | $2.50 / $0.40 / $5.00 | **Not offered as this ID.** LocAI lists a generic `grok-4.20` with effort **off** ("always-on thinking"). |
| `grok-4.20-0309-non-reasoning` | 1M | same | same | **Not offered.** |
| `grok-4.20-multi-agent-0309` | 1M | same | same | **Not offered.** Relevant to Hub. |
| `grok-build-0.1` | 256k | $1.00 / $0.20 / $2.00 | $2.00 / $0.40 / $4.00 | Code tab. **Not on the Projects whitelist.** |

xAI's own "which model" line: for code **and** chat, use Grok 4.6. LocAI's Code tab still treats 4.5 + Build as the coding pair.

**Retirement (confirmed, May 15 2026):** `grok-4-1-fast-*`, `grok-4-fast-*`, `grok-4-0709`, `grok-code-fast-1`, `grok-3`, `grok-imagine-image-pro` redirect. `grok-imagine-image-quality` itself retires **2 Nov 2026** in favour of `grok-imagine-image-2.0`. LocAI still lists Quality as a current Imagine model (correct until that date). `calculateChatCost` still has a `grok-code-fast-1` row that now bills at 4.3 rates if anyone still sends it.

Knowledge cutoff of Grok 4.6: **1 Feb 2026**. Image input: jpg/png, 20MiB, no count cap. `logprobs` ignored on grok-4.20 and newer.

### 1.2 Imagine / Voice (confirmed)

| Model ID | What | LocAI |
|---|---|---|
| `grok-imagine-image-2.0` | t2i / i2i · quality control | Text→Image / Image→Image default |
| `grok-imagine-image-quality` | t2i / i2i | Listed. Retires 2 Nov 2026. |
| `grok-imagine-image` | t2i / i2i speed | Listed |
| `grok-imagine-video-1.5` | t/i/audio → video, native 1080p T2V/I2V | Video tabs |
| `grok-imagine-video` | t/i/video → video | Video tabs |
| `grok-voice-think-fast-2.0` | speech-to-speech | **No LocAI space** |
| Speech-to-text / TTS | REST / stream / chars | **No LocAI space** |

Imagine client: `src/utils/api.ts` — `/v1/images/generations`, `/edits`, `/v1/videos/generations|edits|extensions`, poll `/v1/videos/{request_id}`.

### 1.3 Tools (confirmed) vs LocAI registry

Server-side tools on **Responses**. LocAI routes hosted tools / MCP / (client tools + effort) to `POST /v1/responses`. Plain chat stays on `POST /v1/chat/completions`. Live Search (`search_parameters` on completions) is retired (410). Do not revive it.

| Tool | Wire name | In `TOOL_CAPABILITIES.xai`? |
|---|---|---|
| Web search | `web_search` | yes |
| X search | `x_search` | yes |
| Code | `code_interpreter` | yes |
| Image gen in-chat | `image_generation` | yes |
| File attachments | `attachment_search` | **no** |
| Collections / RAG | `collections_search` / `file_search` | **no** (a price row exists in `costs.ts` with no UI) |
| View image from search | `view_image` | **no** |
| View X video | `view_x_video` | **no** |
| Remote MCP | per-server | yes (Responses) |

`toolAllowedOnModel` explicitly allows `xSearch` and `imageGeneration` on `grok-build-*`. Every other xAI chat model inherits the full hosted set.

### 1.4 The Grok image question (parity)

There are **three** image-out paths. They are not interchangeable.

1. **Hosted tool** `image_generation` on Responses. Chat, Code, Projects and the Roundtable all pass `imageGeneration` into `sendChatViaResponses`, which pushes `{ type: 'image_generation' }`. The model draws inside the turn. This is **not** a call to `grok-imagine-image-2.0`.
2. **App tool** `generate_image` (`appTools.ts`). HITL card. The handler calls the **dedicated Imagine / GPT Image / Gemini image APIs**. Kimi and Claude borrow a neighbour and the tool description says so.
3. **Generative tabs** (Text→Image, Image→Image, Compare T2I). Always the dedicated Imagine model IDs.

So: asking Grok for a picture **in chat with the Image generation toggle on** is a tool call, not an Imagine-model request. Asking with the app tool on, or from a generate tab, hits Imagine. If the hosted toggle is off and the app tool is off, the model can only describe a picture.

### 1.5 Project drift (xAI, v5.4.1)

- Code tab omits `grok-4.6`, which xAI now names as the coding model.
- Projects whitelist omits `grok-build-0.1`.
- Generic `grok-4.20` is not one of the three official dated SKUs.
- Long-context 2× billing at ≥200k is not in `calculateChatCost`.
- Collections / attachment / view_image / view_x_video still absent from the tool registry.
- Voice API is not a space.
- Multi-agent SKU is not selectable (Hub implication).

---

## 2. OpenAI (GPT)

Official: [developers.openai.com/api/docs/models](https://developers.openai.com/api/docs/models) · [all models](https://developers.openai.com/api/docs/models/all) · [GPT-6 Astra](https://developers.openai.com/api/docs/models/gpt-6-astra) · [pricing](https://openai.com/api/pricing) · deprecations in platform `llms-full.txt` (4 Sep 2026).

Base in LocAI: `/openai` → `https://api.openai.com` (strip prefix). Auth: `Authorization: Bearer`.

### 2.1 Current flagship text (confirmed)

| Model ID | Alias | Context | Effort | Input / cached / output per 1M | LocAI |
|---|---|---|---|---|---|
| `gpt-6-astra` | — | 1.05M, max out 128k | low / medium / high / xhigh / max (**no `none`**) | $10 / $1.00 / $50. Prompts >272k input: **2× input+cache, 1.5× output for the whole request** | Chat + Code fallback. Greyed if the key does not list it. `astraLongPromptMultiplier` is wired. |
| `gpt-5.6-sol` | `gpt-5.6` | 1.05M | none–max | $4 / $0.40 / $20 (promo through ≥21 Nov 2026) | Chat |
| `gpt-5.6-terra` | — | 1.05M | none–max | $2 / $0.20 / $12 | Chat default |
| `gpt-5.6-luna` | — | 1.05M | none–max | $0.20 / $0.02 / $1.20 | Chat |
| `gpt-5.5` / `gpt-5.5-pro` | — | — | — | $5 / $30 listed in LocAI pricing for 5.5 | 5.5 in fallback; 5.5-pro in curator order only |
| `gpt-5.4` / `gpt-5.4-mini` / `gpt-5.4-nano` | — | 5.4 still on the official models page | 5.4: none–xhigh | 5.4 ~$2.50/$15; mini in LocAI at $0.55/$2.20 | mini in fallback; 5.4 in curator order |
| Codex line | `gpt-5.3-codex` … | Responses-oriented | low/medium/high in LocAI | — | Code tab |

Astra official tools list (Responses): web_search, file_search, image_generation, code_interpreter, hosted_shell, apply_patch, skills, computer_use, mcp, tool_search.

Specialized, correctly **not** first-class in LocAI chat: GPT-5.6 Cyber, Daybreak Red/Blue (authorized cyber only).

Function tools + `reasoning_effort` together are rejected on Chat Completions for the 5.6 family. LocAI routes that combination to Responses.

### 2.2 Image / video / realtime

- Image: `gpt-image-2` (current), plus `gpt-image-1.5`, `gpt-image-1-mini`, `gpt-image-1`. LocAI Images path: `POST /openai/v1/images/generations`. Size rule for `gpt-image-2`: `WxH`, both ÷16, ratio 1:3–3:1, max edge 3840.
- **Sora 2 + Videos API shut down 24 Sep 2026** (official deprecation table, shutdown date 2026-09-24). Compare Video still offers GPT/Sora 2 with a sunset badge. That is 18 days from this compile date.
- Realtime / TTS / transcribe families exist and are not LocAI spaces. `whisper-1` / `gpt-4o-transcribe*` notified for removal 26 Feb 2027.

### 2.3 Tools vs LocAI

Wired: web_search, code_interpreter (auto container), image_generation, file_search (needs vector store id), computer (HITL screenshot card), tool_search, hosted shell, skills.

**Registered and hard-off:** `apply_patch`. Request builder can send `{type:'apply_patch'}`. `toolAllowedOnModel` returns `false` for every model because the stream parser does not yet turn `apply_patch_call` into an approval card. Hub Phase 1 is supposed to switch this on against the project file store.

Computer use gated to `/^gpt-5\.6/` and `/^gpt-6/`. Correctly refused on mini/codex/5.4.

### 2.4 Project drift (OpenAI, v5.4.1)

- `gpt-5.4` is on the official flagship page and only appears if `/v1/models` returns it; it is not in `OPENAI_CHAT_FALLBACK`.
- apply_patch is the honest-off tool: advertised in comments, invisible in the rail.
- Sora clock is running.
- No realtime / TTS / transcription space.
- Chat Completions path still rewrites `max_tokens` → `max_completion_tokens` and sets `stream_options.include_usage` when `apiBase` is set (GPT and Kimi). Correct for current reasoning models.

---

## 3. Google DeepMind (Gemini API)

Official: [ai.google.dev/gemini-api/docs/models](https://ai.google.dev/gemini-api/docs/models) · [pricing](https://ai.google.dev/gemini-api/docs/pricing) · [video](https://ai.google.dev/gemini-api/docs/video)

Base in LocAI: `/gemini` → `https://generativelanguage.googleapis.com`. Auth: `x-goog-api-key` header only (query-string key was removed after it leaked into the Vite log). This is the **Gemini Developer API**, not Vertex.

### 3.1 Chat models

LocAI fallback (v5.4.1): `gemini-flash-latest`, `gemini-flash-lite-latest`, `gemini-3.8-flash`, `gemini-3.7-flash`, `gemini-3.6-flash`, `gemini-3.5-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3.1-pro-preview`.

Official currently also lists: `gemini-3-flash-preview`, `gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gemini-2.5-pro`. 2.5 family shuts **20 Oct 2026** on Gemini Enterprise schedules (Developer API deprecation table still says 2.5-flash-image shuts 2 Oct 2026). LocAI keeps 2.5 image as LEGACY.

Gemini 3.8 Flash launched 2 Sep 2026. Official pricing confirms $0.75 / $3.75 per 1M through 31 Dec 2026, then $1.50 / $7.50 from 1 Jan 2027. v6.2 reconciles the executable rate.

Default badge is `gemini-flash-latest` (alias), not a pinned 3.8, because a brand-new Flash pin was capacity-limited on Ty's key (3.7 503s). That remains the right default policy.

### 3.2 Image / video

Image fallback matches official Nano Banana IDs. Compare / Gemini video uses Veo. Official video page now says **use Gemini Omni Flash (`gemini-omni-1.1-flash`) as the default video model**; Veo 3.1 for scene extension / last-frame / legacy pipelines. LocAI video registry still names the Gemini engine **Veo 3.1** and does not list Omni Flash. Also official: `veo-3.1-lite-generate-preview`.

### 3.3 Tools vs LocAI

Wired: `google_search`, `code_execution`, `url_context`, `file_search` (needs store name).

Hidden on Gemini 2.x when app tools are present — 2.x cannot combine hosted builtins with function tools in one `generateContent` call (400). 3.x can.

**Not wired:** `gemini-2.5-computer-use-preview-10-2025`, Deep Research (`deep-research-preview-04-2026` / Max), Live, TTS.

Temperature: LocAI treats Gemini as free (caller temperature accepted). No effort ladder in `effortFor('gemini')` — Gemini thinking is a different control on the Gemini config panel.

### 3.4 Project drift (Gemini, v5.4.1)

- Omni Flash video missing.
- Computer-use preview model missing.
- Deep Research missing.
- 2.5 image still offered with an October 2026 shut date.
- Hosted tools on 2.x are correctly suppressed rather than left as lying switches.

---

## 4. Moonshot (Kimi)

Official: [platform.kimi.ai/docs/models](https://platform.kimi.ai/docs/models) · [API overview](https://platform.kimi.ai/docs/api/overview) · [list models](https://platform.kimi.ai/docs/api/list-models)

Base in LocAI: `/kimi` → `https://api.moonshot.ai`. Auth: `Authorization: Bearer`. Protocols documented: OpenAI Completions (`/v1/chat/completions`), OpenAI Responses (`/v1/responses`), Anthropic Messages (`/anthropic/v1/messages`). LocAI drives Kimi through the shared OpenAI-shaped client (`apiBase: '/kimi'`), with Responses tried first when search + thinking would otherwise collide on Completions.

### 4.1 Current models (confirmed)

| Model ID | Context | Notes | LocAI |
|---|---|---|---|
| `kimi-k3` | 1M | Flagship, 2.8T, native vision, always reasons. Effort low / high / max. Temp **fixed at 1**. | Fallback + live catalog |
| `kimi-k2.7-code` | 256k | Coding. Cache $0.19 / in $0.95 / out $4.00 | Fallback |
| `kimi-k2.7-code-highspeed` | 256k | Official high-speed K2.7 Code variant (~180–260 tok/s) | **Fallback + live catalog in v6.2.** |
| `kimi-k2.6` | 256k | Vision + thinking/non-thinking. Cache $0.16 / in $0.95 / out $4.00 | Fallback |

K3 list price (platform home): cache hit $0.30 / input $3.00 / output $15.00 per 1M. v6.2 preflight conservatively assumes a cache miss; postflight uses Moonshot's reported cached-token count at the published cache-hit rate where the exact model is known. K2.7 Code cache hit is $0.19/M and K2.6 is $0.16/M. Hosted `$web_search` adds $0.005 per executed search tool call plus model tokens; v6.2 assigns that fee to the search continuation.

**Retired 31 Aug 2026 (404 now):** `kimi-k2.5` and the entire `moonshot-v1` series. LocAI fallback correctly excludes them. Smoke test asserts no retired Kimi ids.

No public image or video generation endpoint. The space has no Generate group on purpose.

### 4.2 Tools vs LocAI

Only `$web_search` (echo execution) is in the registry. Vendor still says the search tool is not for production.

Official Formula tools that exist and are **unwired**: `fetch`, `code-runner` / `quickjs`. Files API (`/v1/files`) exists and is not a hosted file-search tool in LocAI.

K3 rejects any temperature except 1 (`temperatureFor` encodes this). K2.x gets low/high effort only.

### 4.3 Project drift (Kimi, v5.4.1)

- `kimi-k2.7-code-highspeed` missing from the offline list.
- Formula fetch / code-runner missing.
- Anthropic Messages dialect unused (would matter if someone wanted Claude-shaped tools on a Kimi key).
- App tool `generate_image` on Kimi honestly borrows a neighbour.

---

## 5. Anthropic (Claude)

Official: [platform.claude.com models overview](https://platform.claude.com/docs/en/about-claude/models/overview) · [model IDs](https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions) · system cards on anthropic.com · Covered Models policy (Mythos limited).

Base in LocAI: `/anthropic` → `https://api.anthropic.com`. Auth: `x-api-key` + `anthropic-version`.

### 5.1 Current models (confirmed, 6 Sep 2026)

| Model ID | Context | Input / output per 1M | Thinking | Effort | LocAI fallback |
|---|---|---|---|---|---|
| `claude-fable-5-1` | 1M | **$10 / $50** | Adaptive, **cannot disable** | low–max, default high | yes |
| `claude-fable-5` | 1M | $10 / $50 | same | same | yes |
| `claude-opus-5` | 1M | $5 / $25 | Adaptive, can disable | low–max | yes (listed first) |
| `claude-sonnet-5` | 1M | $2 / $10 | Adaptive, can disable | low–max | yes |
| `claude-haiku-4-5-20251001` (`claude-haiku-4-5`) | 200k | $1 / $5 | Budget form only, no effort enum | — | yes |
| `claude-opus-4-8` | 1M | $5 / $25 | Adaptive (LocAI groups with 5-series) | low–max | **not in fallback**; live catalog will keep it |
| `claude-mythos-5-1` / `claude-mythos-5` | — | cache-read 2.5% like Fable 5.1 | always thinks | — | **not in fallback** (limited / Covered Model). Cache multiplier already special-cases `mythos-5-1`. |

Fable 5.1 is Anthropic's "if Opus 5 at high effort is not enough" model, not a writing-only SKU. LocAI blurbs still lean "narrative and style-sensitive long-form writing". The price is flagship-tier ($10/$50), same ballpark as GPT-6 Astra.

5-series rejects `temperature` entirely (`temperatureFor` omits the field; there is no legal fixed value). Thinking-on also forces temperature 1 on older models that still accept the parameter.

Prompt cache: default read 10% of input; Fable/Mythos 5.1 read **2.5%**. Writes 5m ×1.25, 1h ×2. Batch 50% off.

### 5.2 Tools vs LocAI

Wired: `web_search_20250305`, `web_fetch_20250910` (internal id `urlContext`), `code_execution_20250825`, `computer_toolset_20260801`, `browser_toolset_20260801`. Memory is a separate client-shaped tool (`ChatConfig.memory`), not this registry. Text editor remains unwired.

Computer / browser gated off Haiku; allowed on fable-5, opus-5, sonnet-5, opus-4-8.

### 5.3 Project drift (Anthropic, v5.4.1)

- Fallback omits Opus 4.8 (still current, same price as Opus 5).
- Mythos correctly held out of the offline list.
- Fable 5.1 product copy undersells the agentic positioning Anthropic now leads with.
- No generate tabs (correct — Anthropic has no image/video endpoint).
- Text editor / Files-as-hosted-search not wired.

---

## 6. Settings accepted per model family (Interact)

One registry: `src/utils/modelCapabilities.ts`. Surfaces must read it. Inventing a per-page temperature is how Compare used to 400 Kimi.

| Family | Temperature | Effort | Thinking | Max tokens notes |
|---|---|---|---|---|
| Grok 4.6 | caller | low / medium / high / extra(xhigh). Default high | n/a | no published text output cap |
| Grok 4.5 / 4.3 | caller | low / medium / high. Default high | n/a | |
| Grok 4.20 (LocAI id) | caller | none in UI ("always on") | n/a | official SKUs split reasoning vs not |
| Grok Build | caller | none in UI | n/a | |
| GPT-6 Astra | rejected (fixed 1) | low / medium / high / extra / max. **No Off** | n/a | 128k max out; 272k surcharge |
| GPT-5.6 * | rejected (fixed 1) | none / low / medium / high / extra / max | n/a | 128k max out |
| GPT-5 / o-series / Codex | rejected (fixed 1) | low / medium / high | n/a | |
| Gemini 3.x Flash / Pro | caller | no LocAI effort ladder | Gemini-native thinking on Gemini panel | 1M-class context |
| Kimi K3 | **only 1** | low / high / max. No Off, no Medium | always on | 1M |
| Kimi K2.x | caller | low / high | optional on K2.6 | 256k |
| Claude 5 / Fable / Mythos | **omit field** | low–max (no Off rung; Off lives on thinking) | Fable/Mythos: always adaptive, cannot disable. Opus/Sonnet 5: adaptive, can disable | 128k sync out |
| Claude Haiku 4.5 | caller unless thinking | no effort | budget thinking, min 1024 | 64k max out |
| Claude 4.8 | omit if classified 5-like | low–max | adaptive | |

Generative-tab settings (aspect, quality, resolution, count, duration) live in the image/video pages and `imageCapabilities` / `videoCapabilities` / `costs.ts`, not in `modelCapabilities.ts`. That split is correct: chat models and image models are different APIs.

---

## 7. Gaps found in LocAI (summary)

Numbered so a later build can pick them up. Not a build list unless Ty says so.

**G1.** xAI Code tab does not offer `grok-4.6`. Official docs say 4.6 is the coding model.

**G2.** xAI Projects whitelist omits `grok-build-0.1`. Code tab omits 4.6. Same model, two surfaces, two different menus — lifecycle-rule violation waiting to happen.

**G3.** LocAI `grok-4.20` is not any of the three official dated SKUs.

**G4.** xAI long-context 2× billing (≥200k prompt) is unpublished in the cost helper. Long Projects / Roundtables will under-read.

**G5.** xAI hosted tools missing: `collections_search` / `file_search`, `attachment_search`, `view_image`, `view_x_video`.

**G6.** xAI / OpenAI / Gemini Voice + Realtime + Live + TTS: vendor yes, LocAI no space.

**G7.** OpenAI `apply_patch` registered, request-wired, rail-off. Hub Phase 1 depends on finishing the HITL half.

**G8.** OpenAI Sora 2 / Videos API dies **24 Sep 2026**. Compare Video still sells it.

**G9.** Gemini Omni Flash (`gemini-omni-1.1-flash`) is now the documented default video model. LocAI still frames Gemini video as Veo 3.1 only.

**G10.** Gemini computer-use preview model and Deep Research models are unwired.

**G11.** Kimi `kimi-k2.7-code-highspeed` missing from fallback. Formula `fetch` and `code-runner` unwired.

**G12.** Claude fallback omits current `claude-opus-4-8`. Fable 5.1 blurb does not match Anthropic's current positioning.

**G13.** Three image-out paths (hosted tool vs app tool vs Imagine/Images API) are easy to confuse in the UI. The code distinguishes them; the user-facing copy only sometimes does.

**G14.** `Research.md` (this file's predecessor) was frozen at v5.2.8 while the app moved to v5.4.1 — GPT-6 Astra, Claude Fable 5.1, Gemini 3.8, apply_patch, computer/browser HITL all landed after that compile.

**G15.** `App.tsx` is 4,749 lines. Hub plan Phase 1 already names extracting `senders.ts` / `runAppTool.ts` as overdue and blocking.

---

## 8. Official doc index used in this compile

- xAI models: https://docs.x.ai/developers/models
- xAI models markdown: https://docs.x.ai/developers/models.md
- xAI May 15 retirement: https://docs.x.ai/developers/migration/may-15-retirement
- xAI tools: https://docs.x.ai/developers/tools/overview
- OpenAI models: https://developers.openai.com/api/docs/models
- OpenAI all models: https://developers.openai.com/api/docs/models/all
- OpenAI GPT-6 Astra: https://developers.openai.com/api/docs/models/gpt-6-astra
- OpenAI deprecations (llms-full): https://platform.openai.com/docs/llms-full.txt
- Gemini models: https://ai.google.dev/gemini-api/docs/models
- Gemini pricing: https://ai.google.dev/gemini-api/docs/pricing
- Gemini video: https://ai.google.dev/gemini-api/docs/video
- Kimi models: https://platform.kimi.ai/docs/models
- Kimi API overview: https://platform.kimi.ai/docs/api/overview
- Anthropic models overview: https://platform.claude.com/docs/en/about-claude/models/overview
- Anthropic model IDs: https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions
- Anthropic covered models: https://support.claude.com/en/articles/15425695-covered-models
