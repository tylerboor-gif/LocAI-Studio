# v6.4.3 Provider Research Pack — 2026-09-12 Console Confirmation Addendum

> **Authority / use.** This document carries forward the v6.4.2 first-party research pack and adds
> owner-captured evidence from the providers' own consoles/docs on **2026-09-12**. The addendum below
> **supersedes conflicting older pricing/model-lifecycle statements in the carried-forward pack**.
> Builders should read this file instead of conducting another provider research pass.
>
> **Evidence hierarchy for this file:** owner live runtime/wire evidence → owner-captured official
> provider console/docs → previously retrieved first-party docs → secondary corroboration.
>
> **Do not infer missing prices.** If an exact creative rate is not confirmed below or in the
> carried-forward first-party pack, LocAI must continue to record it as `Unknown`, never `$0`.

**Confirmation key:** `[CONSOLE-2026-09-12]` = captured from the provider's own authenticated
console or official API documentation by the owner on 2026-09-12.

> **v6.4.3 build addendum.** Two further owner-captured confirmations were applied during the build:
> Tokyo officially uses `{WorkspaceId}.ap-northeast-1.maas.aliyuncs.com` and the legacy DashScope
> domain is not supported there — which is why LocAI constructs that host server-side rather than
> letting the browser dial it. And the Tokyo console confirms `qwen3.8-flash` at 1M context / 128K
> max output with **$0.113/M input and $0.382/M output**, now marked provider-console-confirmed in
> `providerProfiles.ts`.
>
> Alibaba keys additionally carry a workspace Access Scope and an optional IP allowlist, so
> "this model exists in this region" does not imply "this key may call it". v6.4.3 builds no key
> introspection; it classifies 401 as authentication and 403 as authorization, and neither is allowed
> to alter regional capability truth.

---

## A. Provider-confirmed pricing/model updates — authoritative for v6.4.3

### A1. DeepSeek direct API `[CONSOLE-2026-09-12]`

The official DeepSeek **Models & Pricing** page shown by the owner confirms that both production
models are now live:

| API model | Provider model version | Context | Max output | Vision |
|---|---|---:|---:|---|
| `deepseek-flash` | DeepSeek-V4.1-Flash | 1M | 384K | Yes |
| `deepseek-v4-pro` | DeepSeek-V4-Pro-0813 | 1M | 384K | No |

Both rows show JSON output, tool calls, Responses API, Anthropic API and chat-prefix completion.
The page also states both non-thinking and thinking modes are supported. FIM completion is
non-thinking-mode only.

**Direct DeepSeek pricing, USD per 1M tokens:**

| Rate | Flash off-peak | Flash peak | V4 Pro off-peak | V4 Pro peak |
|---|---:|---:|---:|---:|
| Cache-hit input | $0.003 | $0.006 | $0.022 | $0.044 |
| Cache-miss input | $0.15 | $0.30 | $0.66 | $1.32 |
| Output | $0.60 | $1.20 | $1.98 | $3.96 |

Provider concurrency shown: Flash **2500**, V4 Pro **500**.

**Supersedes older pack statements:** V4 Pro is no longer a future migration placeholder; it is a
live model. The provider page now shows **384K max output** for both models. Keep the existing
DeepSeek peak/off-peak time resolver unless later runtime evidence disproves it.

**v6.4.3 consequence:** the DeepSeek Chat/Code model selector may expose both exact API IDs above.
Do not give V4 Pro vision capability; the official page explicitly says vision is not supported.

---

### A2. Z.ai direct API `[CONSOLE-2026-09-12]`

The official Z.ai pricing page shown by the owner confirms:

| Model | Context | Input / 1M | Cached input / 1M | Output / 1M | Input modality shown |
|---|---:|---:|---:|---:|---|
| `glm-5.3-flash` | 1M | $0.15 | $0.03 | $0.50 | Image · Video · File · Text |
| `glm-5.3` | 1M | $1.40 | $0.26 | $4.40 | Text |

This closes the prior 1M-vs-1.31M uncertainty for **GLM-5.3-Flash** for the v6.4.3 reference.
Do not use the expired Flash launch-promo values.

**v6.4.3 consequence:** the Z.ai Chat/Code model section may expose GLM-5.3-Flash and GLM-5.3
through the same proven text transport **only if the existing generic Z.ai model-id path accepts the
selected model without a new transport fork**. Seed only the capabilities actually confirmed by
existing first-party research; unverified GLM-5.3 tool/modal capability remains `unknown`.

---

### A3. Alibaba Cloud Model Studio — Japan pricing page `[CONSOLE-2026-09-12]`

The owner captured the authenticated Model Studio pricing page with **Japan (Tokyo)** selected.

The visible Qwen rows are `qwen3.7-plus` / `qwen3.7-plus-2026-05-26`, not `qwen3.8-flash`.
Therefore this screenshot **does not supersede or independently confirm the existing
`qwen3.8-flash` Japan rate in the carried-forward research pack**.

Provider-confirmed visible Japan Qwen 3.7 Plus pricing:

| Model / input tier | Input / 1M | Output / 1M | Implicit cache hit / 1M | Explicit cache creation / 1M | Explicit cache hit / 1M |
|---|---:|---:|---:|---:|---:|
| `qwen3.7-plus`, input ≤256K | $0.40 | $1.60 | $0.08 | $0.50 | $0.04 |
| `qwen3.7-plus`, 256K < input ≤1M | $1.20 | $4.80 | $0.24 | $1.50 | $0.12 |
| `qwen3.7-plus-2026-05-26`, input ≤256K | $0.40 | $1.60 | $0.08 | $0.50 | $0.04 |
| `qwen3.7-plus-2026-05-26`, 256K < input ≤1M | $1.20 | $4.80 | $0.24 | $1.50 | $0.12 |

The same Alibaba page also displays **Alibaba-hosted third-party DeepSeek** rates. Those rates are
for Alibaba's hosted offering and **must not replace LocAI's direct DeepSeek provider pricing**:

| Alibaba-hosted model | Tier | Input / 1M | Output / 1M | Implicit cache hit / 1M |
|---|---|---:|---:|---:|
| `deepseek-v4-flash-0731` | off-peak | $0.22 | $0.66 | $0.022 |
| `deepseek-v4-flash-0731` | peak | $0.44 | $1.32 | $0.044 |
| `deepseek-v4-pro` | displayed base row | $2.40 | $4.80 | $0.20 |
| `deepseek-v4-flash` | displayed base row | $0.20 | $0.40 | $0.04 |

**Important:** v6.4.3 remains scoped to `qwen3.8-flash` for Alibaba text. Do **not** add Qwen 3.7
Plus merely because its price is visible here. The screenshot is retained as provider-console
evidence and as proof that Alibaba pricing is region/model/tier state, not one provider constant.

---

## B. Owner live-smoke evidence — 2026-09-12

This is runtime evidence, not a replacement for provider contract documentation.

| Path | Result | What is established |
|---|---|---|
| DeepSeek direct Chat no-tool canary | PASS | `deepseek-flash` currently resolves and answers through LocAI |
| Z.ai GLM-5.3-Flash direct Chat no-tool canary | PASS | Z.ai key/proxy/text path works |
| Alibaba Qwen direct Chat | FAIL before provider response | Browser CORS preflight blocked the workspace-scoped `*.maas.aliyuncs.com` call |
| DeepSeek Project source-tool canary | FAIL/incomplete | DeepSeek Responses transport advertises the function but LocAI does not complete the function-call continuation loop |
| Z.ai Project source-tool canary | PASS | Project routing + on-demand file tool + GLM continuation works |
| Alibaba Project source-tool canary | blocked | Same Alibaba browser-CORS path |
| GLM-Image owner smoke | FAIL once with HTTP 502 | Endpoint/request contract not disproved; new adapter lacks the mature transient-gateway/retry seam |
| Qwen Image / Wan | not run | Correctly withheld until Alibaba text reaches the provider |

**Implementation consequence:** do not spend more owner API money reproducing these failures before
the v6.4.3 fixes. Deterministic fixtures should prove the repaired local seams first.

---

## C. Pricing items still intentionally unresolved

The owner-provided console captures do **not** establish the exact production rates for:

- GLM-Image per image;
- CogVideoX-3 video;
- Qwen Image 3.0 `qima_*` tiers;
- Wan 3.0 per-second output;
- `qwen3.8-flash` Japan rate beyond the existing first-party research already carried below.

For v6.4.3, **do not perform a new broad pricing-research pass**. Preserve the already documented
first-party values where present. Where the exact creative rate is absent, keep `Unknown`.

---

# Carried-forward v6.4.2 provider research

The material below is preserved for transport schemas, capability limits, region rules and creative
contracts. Where it conflicts with Sections A–C above, Sections A–C win.

## Carried-forward source: v6.4.2 Provider Research Pack

**Purpose.** The FINAL FROZEN BUILD BRIEF §35 lists source URLs and the facts to retrieve from
them; it does not contain the schemas themselves. This file is the retrieved result, so the build
does not have to re-fetch. **Read this instead of re-researching.** Where a fact is still missing
it is listed under "Open items" with the exact page to pull.

**Retrieved:** 2026-09-11. **Method:** first-party provider documentation only.
Aggregator listings (OpenRouter, Novita, Runware, Atlas Cloud, Vercel, DeepInfra) were deliberately
**excluded as contract sources** — their schemas and prices are their own platform's, not the
provider's. They are cited only where noted as corroboration for a price, never for transport shape.

**Confidence key:** `[DOC]` read from first-party docs · `[SEC]` convergent secondary sources,
first-party page not directly retrievable · `[OPEN]` not yet retrieved.

---

## 1. DeepSeek

### 1.1 Identity
| Field | Value | Conf |
|---|---|---|
| API model ID | `deepseek-flash` | [DOC] |
| Serves | DeepSeek-V4.1-Flash | [DOC] |
| Released | 2026-09-10 | [DOC] |
| Base URL | `https://api.deepseek.com` | [DOC] |
| Context | 1,048,576 | [DOC] |
| Max output | 131,072 (384K cited for V4 family; verify per model) | [SEC] |
| Modalities | text + image in, text out | [DOC] |
| Retired aliases | `deepseek-v4-flash`, `deepseek-v4-flash-vision-exp` temporarily route here | [DOC] |
| Migration | from 04:00 UTC 2026-09-14, `deepseek-v4-pro` also routes to V4.1 Flash at Flash rates until V4.1 Pro ships | [DOC] |

**Do not** hardcode `deepseek-v4-flash`; it is a compatibility route, per §26.1.

### 1.2 Responses API transport `[DOC]`
`POST /responses`, OpenAI Responses format. **Stateless** — the server stores nothing, so LocAI
sends full history each turn. This suits the existing Projects model, which already owns durable state.

**Accepted input item types** (everything else is *silently ignored*):
`message`, `function_call`, `function_call_output`, `custom_tool_call`, `custom_tool_call_output`,
`reasoning`, `web_search_call`.

Message roles: `user`, `assistant`, `system`, `developer` (developer treated as user).

**Tools — the important constraint.** Only `function` tools and the hosted `web_search` tool are
supported. **All other built-in tool types are ignored**, silently. Function names must be
non-empty, ≤128 chars, match `^[a-zA-Z0-9_-]+$`, and be unique across the tool array.

> This is the same failure class as the v6.4.1 §5.1 Kimi "unsupported tool type" bug. Apply the
> same serialization guard: emit valid function shapes, drop provider-hosted tools the endpoint
> does not support, and never emit an empty `type`.

**Images.** `input_image` content parts with `image_url` (http(s) URL ≤8192 chars, or a
`data:` base64 URL) or `file_id`. Permitted only in `user`/`developer` messages and in
`function_call_output`/`custom_tool_call_output` outputs. **Images in `system` or `assistant`
messages return 400.** Limits: 32 MiB per inline image, 64 MiB per `file_id` image, 600 images
per request.

### 1.3 Pricing `[SEC]` — effective 04:00 UTC 2026-09-10
Per 1M tokens, USD. **Peak is exactly 2x off-peak.**

| Rate | Off-peak | Peak |
|---|---|---|
| Cache-hit input | 0.003 | 0.006 |
| Cache-miss input | 0.15 | 0.30 |
| Output | 0.60 | 1.20 |

**Peak window:** 01:00–04:00 and 06:00–10:00 UTC, **Monday–Friday**. All other hours, and all
weekend, are off-peak. Images bill as input tokens (up to ~1024 tokens/image).

> **Build consequence:** a flat per-token rate misprices DeepSeek by up to 2x. The spend engine
> needs a time-of-day resolver, and the receipt should record which tier applied. If that is more
> than a localized change, classify as `Derived` and record the tier — do not silently pick one.

> **Brief correction:** §26.3 lists "AA observed price $0.30/$1.20" as external evidence. Those
> are DeepSeek's own **peak** rates, not an independent AA observation. Do not store them as a
> separate evidence class.

### 1.4 External evidence seed (§26.3) `[OPEN]`
AA Intelligence Index v4.3 = 40, ~194 t/s, 1M context. Retrieve exact index version, effort label
and date from `artificialanalysis.ai/models/deepseek-v4-1-flash` before storing. Store as external
evidence with exact model ID + methodology version + retrieval date, never merged into pricing truth.

---

## 2. Z.ai / GLM

Base URL `https://api.z.ai/api`. Bearer auth.

### 2.1 GLM-5.3-Flash text `[DOC]` identity / `[SEC]` pricing
| Field | Value |
|---|---|
| Model code | `glm-5.3-flash` |
| Released | 2026-08-26 |
| Params | 320B total / 18B active |
| Context | 1M (some listings 1,310,720 — confirm on model page) |
| Max output | 131,072 |
| Input | text, image, video, files · Output: text |
| Tools | function calling, structured output, streaming, context caching |
| Thinking | **always on, cannot be disabled** |

**Pricing (list, per 1M):** input $0.15 · cached input $0.03 · output $0.50.
A 50% launch promo ($0.075/$0.015/$0.25) ran until **2026-09-09 16:00 UTC and has now expired**.

> **Aggregator trap:** OpenRouter/Novita still display $0.075/$0.25. That is the dead promo rate.
> Use list. This is exactly why aggregators are excluded as price sources.

The brief's §27.2 figures ($0.15/$0.50) are therefore **correct as of today**.

### 2.2 GLM-Image `[DOC]`
`POST /paas/v4/images/generations`

Request: `model` (`glm-image` | `cogview-4-250304`), `prompt` (required), `quality`
(`hd` default for glm-image | `standard`), `size`, `user_id` (6–128 chars, optional).

`size` for `glm-image`: default `1280x1280`; enums `1568x1056`, `1056x1568`, `1472x1088`,
`1088x1472`, `1728x960`, `960x1728`. Custom: each side 1024–2048px, divisible by **32**, total
pixels ≤ 2^22. (cogview-4 differs: 512–2048, divisible by 16, ≤ 2^21.)

Response: `created`, `data[].url`, `content_filter[]` with `role` and `level` (0 most severe → 3
least). **`data` currently contains exactly one image — there is no `n` parameter.**

> **Build consequences:** (a) no Result Sets for GLM-Image — single asset per call;
> (b) `hd` takes ~20s vs ~5–10s for `standard`, so the loader needs a realistic estimate;
> (c) **URL expires after 30 days** — archive to Gallery on receipt regardless;
> (d) GLM-Image is **text-to-image only**. No edit endpoint. §27.3's caution was correct.

### 2.3 Z.ai video `[DOC]`
`POST /paas/v4/videos/generations` — **async**.

Request: `model` (`cogvideox-3` only), `prompt` (≤512 chars), `quality` (`speed` default |
`quality`), `with_audio` (bool, default false), `image_url` (array; URL or base64; PNG/JPEG/JPG,
≤5MB), `size`, `fps` (30 | 60, default 30), `duration` (**5 or 10 only**), plus `request_id`
(6–64) and `user_id`.

`size` enums: `1280x720`, `720x1280`, `1024x1024`, `1920x1080`, `1080x1920`, `2048x1080`,
`3840x2160`. Default: short side 1080, long side from source ratio.

Modes: text-to-video (prompt only) · image-to-video (1 image) · **first/last frame** (2 images —
first is first frame, second is last). **First/last frame mode only works in `speed` quality.**

Submit returns: `model`, `id` (task id), `request_id`, `task_status`.

**Poll:** `GET /paas/v4/async-result/{id}` → `model`, `task_status`
(`PROCESSING` | `SUCCESS` | `FAIL`), `video_result[]` with `url` and `cover_image_url`,
`request_id`. Same endpoint serves async image results.

> **Brief corrections (§27.3):** Z.ai's catalog contains **no Vidu** models — the docs index has no
> such entry and the video schema accepts only `cogvideox-3`. There is also **no reference-to-video**
> mode. Drop both claims. Note also that the control surface is nothing like xAI's: duration is a
> two-value enum (5/10), not a 1–15s slider, so `DurationControl` must be capability-gated or a
> provider-native control used instead.

### 2.4 Useful pages not in the brief's link set
`api-reference/llm/chat-completion` (text transport) ·
`api-reference/image/generate-image-async` + `image/get-image-status` ·
`guides/overview/pricing` · `guides/vlm/glm-5.3-flash` ·
`guides/capabilities/function-calling`, `.../thinking-mode`, `.../cache` · `guides/tools/web-search` ·
full OpenAPI at `https://docs.z.ai/openapi.json`.

---

## 3. Alibaba / Qwen / Wan

### 3.1 Connection shape — affects the v6.4.1 registry `[DOC]`
Endpoints are **workspace-scoped and region-bound**:

```
https://{WorkspaceId}.{region}.maas.aliyuncs.com/...
```

Regions seen: `ap-southeast-1` (Singapore), `cn-beijing`, `cn-hongkong`, `eu-central-1`
(Frankfurt), `ap-northeast-1` (Tokyo), `us-east-1` (US Virginia).

**Model, endpoint URL and API key must all belong to the same region. Cross-region calls fail.**
Legacy domains `dashscope.aliyuncs.com` (Beijing) and `dashscope-intl.aliyuncs.com` (Singapore)
still work and remain a valid simpler v1.

**Routing and auth model — design to this and nothing else.** An Alibaba call resolves on four
declared values: **selected region + workspace + matching API key + endpoint/service scope**.
That is the whole model.

> **Do not design around VPN, proxy or user location.** Network egress is not part of the routing
> or auth contract and must not appear in the connection schema, capability gating, region
> defaulting, or any recommendation logic. VPN/proxy behavior is a **troubleshooting concern only**
> — relevant when diagnosing a failed call, never when modeling one.

**Connection test requirement.** A region mismatch, an unprovisioned workspace, a wrong-scope key
and a transport failure surface as similar-looking errors. The connection test must report back the
resolved **region, workspace, endpoint/service scope, and the verbatim provider error**, so the
user diagnoses from declared values plus the provider's own message rather than guessing.

> **v6.4.1 gap:** `providerConnections.ts` models Alibaba as
> `configLabel: 'Region', configOptions: ['International','China']`. That cannot express a
> WorkspaceId, and the two-value region list does not match the six real regions. §9.1's registry
> schema needs a provider-specific config shape before the Alibaba adapter lands.

> **Region is a price and availability dimension, not just routing** — see 3.2 and 3.3.

### 3.2 Qwen3.8-Flash `[DOC]`
Model ID `qwen3.8-flash`. Input: **image, text, video**. Output: text.
Compatible with **OpenAI and Anthropic** protocols.

Context: window 1,000,000 · max input 991,808 · max output 131,072 ·
thinking-mode max input 983,616 · max chain-of-thought 262,144.

Capabilities: function calling, structured outputs, partial mode, context cache — supported in all
regions. Batch inference and fine-tuning unsupported everywhere.

> ⚠️ **Web Search per-region availability is CONTESTED — do not build against either reading.**
> The region tables on the `qwen3-8-flash` model page as retrieved 2026-09-11 showed Web Search
> supported in Beijing and Singapore and *unsupported* in Hong Kong, Frankfurt, Tokyo and US
> Virginia. Current first-party documentation indicates Web Search **is** supported in the
> **Global** scope covering Virginia, Hong Kong, Tokyo and Frankfurt. The retrieved matrix is
> therefore stale, wrong, or the model page's table is not the authority for this capability.
>
> **Required at implementation:** re-check exact per-region capabilities against the *current*
> official model page **and** the dedicated Web Search documentation before seeding the Alibaba
> capability profile. Treat the Web Search row as `unknown` until verified — per §20, `unknown`
> stays `unknown` rather than being guessed in either direction. This matrix must be read live,
> not inherited from this document.

**Pricing varies by region** (USD per 1M tokens):

| Region | Input | Output | Implicit cache | Explicit cache create | Explicit cache read |
|---|---|---|---|---|---|
| Singapore (International) | 0.15 | 0.47 | 0.016 | 0.20 | 0.016 |
| Beijing / HK / Frankfurt / Tokyo / US-Virginia | 0.113 | 0.382 | 0.014 | 0.177 | 0.014 |

> **Brief note:** §28.1's $0.113/$0.382 baseline is right for the global regions but **wrong for
> Singapore**, which is the most expensive of the six — not the cheapest. Singapore is easy to land
> on by accident because Alibaba's doc examples use it and the legacy `dashscope-intl` domain maps
> to it, so an implementation that inherits the legacy endpoint silently pays the premium tier.
> Price must be resolved from the connected region, never stored as one model-level constant.

> **Build consequence:** the Model Profile (§20) needs region as a first-class dimension for
> Alibaba — the same model ID has different tool capability and different price depending on where
> the key lives. This is the strongest argument for doing the registry work (chunk 1) before any
> Alibaba adapter.

Rate limits: Beijing/Singapore use dynamic spend-tiered TPM; other regions 30,000 RPM / 5M TPM.

### 3.3 Qwen Image 3.0 `[DOC]`
Models: `qwen-image-3.0`, `qwen-image-3.0-pro`. Both do **T2I and I2I/editing**. Output PNG.
Pixel area 512×512 to 2048×2048, aspect ratio 1:8 to 8:1. Last doc update 2026-09-10.

**Three access methods, identical capability:**

1. **OpenAI-compatible (sync only)** — `POST {base}/compatible-mode/v1/images/generations`.
   All params top-level. `model`, `prompt` (≤~4500 tokens), `image` (string or array, 1–3, omit
   for T2I), `n` (1–6), `size` (`auto` or `WxH` — **letter `x`**), `negative_prompt`, `seed`,
   `prompt_extend` (default true), `prompt_extend_mode` (`direct` default | `agent`, agent is
   T2I-only), `enable_thinking` (default true, requires prompt_extend), `watermark` (default false).
   Extension fields go in `extra_body` when using an SDK.
   **Not supported:** async, streaming, `/images/edits`, multipart, mask. `response_format=b64_json`
   is accepted but ignored — you always get URLs.
2. **DashScope sync (recommended)** — `POST {base}/api/v1/services/aigc/multimodal-generation/generation`.
   Nested `input.messages[0].content[]` with `{"text":...}` and `{"image":...}` parts, plus
   `parameters{}`. **Single-round only — exactly one message object.** T2I = one text part;
   I2I = 1–3 image parts + exactly one text part. `size` uses **asterisk** `1024*1024`.
3. **DashScope async** — different path
   `POST {base}/api/v1/services/aigc/image-generation/generation` plus header
   `X-DashScope-Async: enable`. Returns `output.task_id` + `task_status: PENDING`.
   Poll `GET {base}/api/v1/tasks/{task_id}`.

> **Separator trap:** `1024x1024` on OpenAI-compat, `1024*1024` on DashScope. Same concept, two
> encodings, silent 400 if crossed.

Image input: JPG/JPEG/PNG/BMP/TIFF/WEBP/GIF, sides 384–2048px, ≤10MB, public URL or
`data:{mime};base64,{data}`. `null` / empty array → 400.

Response (sync DashScope): `output.choices[0].message.content[0].image` = PNG URL.
OpenAI-compat: `data[].url`. **URLs valid 24 hours.**

`usage` returns **metering, not tokens**: `output_width`, `output_height`, `input_image_count`,
`input_image_type`, `output_image_count`, `output_image_type`. Billing tiers are
`qima_input_1k` / `qima_input_2k` and `qima_output_1k` / `qima_output_2k`, split at a pixel
area of 2,250,000.

> **Build consequences:** `n` of 1–6 means Result Sets **do** apply here (unlike GLM-Image).
> 24-hour URLs mean immediate Gallery archiving. Task polling state machine:
> `PENDING → RUNNING → SUCCEEDED | FAILED`, also `CANCELED` / `UNKNOWN`; `task_id` valid 24h.

### 3.4 Wan 3.0 video `[DOC]` — **currently in preview**
`POST {base}/api/v1/services/aigc/video-generation/video-synthesis`,
header `X-DashScope-Async: enable` **required** (HTTP supports async only).

Models: `wan3.0-video-prime` (high speed) and `wan3.0-video` (standard).
Up to 30s at 30fps.

`input`: `prompt` (≤20,000 chars) and/or `media[]` — at least one required.
`media[]` entries are `{type, url}` where url is a public URL or base64.

| `type` | Max | Notes |
|---|---|---|
| `first_frame` | 1 | strict first frame |
| `last_frame` | 1 | strict last frame |
| `reference_image` | 10 | referenced as "Image 1…" in prompt |
| `reference_video` | 5 | ≤15s total |
| `reference_audio` | 5 | ≤15s total |
| `file` | 1 | docx/pdf/pptx/xlsx/txt/md etc, ≤100MB, ≤50 pages |
| `link` | 1 | public web page |

**Material combination rules — this is the capability gate §28.3 asks for:**
- `first_frame`/`last_frame` are **mutually exclusive** with
  `reference_image`/`reference_video`/`reference_audio`/`file`/`link`.
- `file` and `link` are mutually exclusive with each other.
- `file`/`link` **may** combine with `reference_*`.
- `reference_image`/`reference_video`/`reference_audio` combine freely.
- Text-to-video = `prompt` only, no `media` at all.

Violations return e.g. *"The two modes are mutually exclusive."* — so the UI must prevent them.

`parameters`: `resolution` (`480P`|`720P`|`1080P`, default 1080P) · `ratio` (`adaptive` default,
`16:9`, `4:3`, `1:1`, `3:4`, `9:16`) · `duration` (int 2–30, default 5; **`-1` = smart duration**;
with video input, input + output ≤30s) · `audio` (bool, **default true**) · `seed` ·
`prompt_extend` (default true) · `watermark` (default false).

Audio on/off does **not** affect price.

Media limits: images 240–8000px/side, ≤8:1 ratio, ≤20MB, no alpha channel on PNG;
video mp4/mov, 1–15s/clip, ≥16fps, 240–4096px/side, ≤100MB/clip; audio wav/mp3, 1–15s, ≤15MB.

**Poll:** `GET {base}/api/v1/tasks/{task_id}` — recommended interval **15s**; generation typically
1–5 minutes. Success returns `output.video_url` (**valid 24h**), `orig_prompt`, timestamps, and
`usage` with `video_count` (always 1), `duration`, `input_video_duration`,
`output_video_duration`, `fps`, `SR` (e.g. 720), `ratio`. `task_id` valid 24h, then `UNKNOWN`.

> **Brief corrections (§28.3):** Wan 3.0 **already covers video editing and extension** through
> `reference_video` + prompt intent — the brief frames those as Wan 2.7-only specialist paths.
> The one genuine 2.7-only capability is `driving_audio` (audio-driven first-frame), which Wan 3.0
> explicitly dropped; Wan 3.0's replacement is the `reference_image` + `reference_audio` combination.
> Wan 2.7 is therefore a **narrower** fallback than planned — good for scope. Also, the brief names
> only `wan3.0-video-prime`; `wan3.0-video` exists alongside it.
> **Wan 3.0 is marked preview** — record in Known Limitations before it backs a production branch.

---

## 4. Cross-cutting build consequences

1. **Region is a first-class dimension for Alibaba** — the same model ID resolves to different
   price tiers by region, and model availability differs outright (Qwen Image 3.0 is not offered in
   US Virginia). Some tool capabilities may also vary by region scope, but that specific matrix is
   contested and must be read live (see §3.2). Model Profile (§20) and the connection registry must
   carry region; capability rows that have not been verified are seeded as `unknown`.
2. **Asset URLs are short-lived everywhere.** Qwen image 24h, Wan video 24h, GLM-Image 30 days.
   Every creative adapter archives to Gallery on receipt; none may store a provider URL as the
   canonical asset.
3. **Three different async patterns.** Z.ai `GET /paas/v4/async-result/{id}` with
   PROCESSING/SUCCESS/FAIL; DashScope `GET /api/v1/tasks/{task_id}` with
   PENDING/RUNNING/SUCCEEDED/FAILED/CANCELED/UNKNOWN; Qwen Image also offers a sync path.
   Do not unify prematurely — wrap per provider behind a shared job/poll helper.
4. **Provider control surfaces genuinely differ.** xAI's 1–15s duration slider does not map to
   Z.ai (5 or 10 only) or Wan (2–30 plus smart `-1`). Capability-gate the control or use
   provider-native ones, per §12's "do not create a universal Generate composer".
5. **Tool serialization discipline.** DeepSeek silently ignores unsupported tool types — the same
   shape of defect as the Kimi bug. Reuse the v6.4.1 §5.1 guard for every new adapter.
6. **Spend classification (§31).** DeepSeek needs peak/off-peak resolution; Qwen needs region
   resolution; Qwen Image bills by pixel-area tier, not tokens; Wan bills per second of output.
   None of these is a flat per-token rate. Where a rate cannot be resolved, record `Unknown` —
   never `$0`.

---

## 5. Open items — retrieve at implementation

| # | Need | Where | Blocks |
|---|---|---|---|
| 1 | GLM-Image price (brief claims $0.015/image) | `docs.z.ai/guides/overview/pricing` | Z.ai Generate spend |
| 2 | Z.ai video pricing | same | Z.ai video spend |
| 3 | GLM chat completion exact schema | `docs.z.ai/api-reference/llm/chat-completion` | GLM text adapter |
| 4 | Qwen Image `qima_*` tier → USD | `alibabacloud.com/help/en/model-studio/model-pricing` | Qwen Image spend |
| 5 | Wan 3.0 per-second rate | same | Wan spend |
| 6 | AA records: DeepSeek V4.1 Flash, GLM-5.3-Flash, Qwen3.8-Flash-Next | `artificialanalysis.ai` | external evidence seed (§20) |
| 7 | Wan 2.7 `driving_audio` specifics | `.../image-to-video-general-api-reference` | only if 2.7 fallback is built |
| 8 | GLM-5.3-Flash exact context (1M vs 1.31M) | `docs.z.ai/guides/vlm/glm-5.3-flash` | profile accuracy |
| 9 | **Qwen3.8 per-region capability matrix, esp. Web Search** — retrieved matrix is stale/contested | current official `qwen3-8-flash` model page **and** the Web Search capability page | Alibaba capability profile (§20) |
| 10 | Per-region model availability beyond Qwen Image (which region lists each creative model) | current per-model endpoint lists | Generate branch gating |

Items 1–5 block spend correctness for their surface. Item 6 blocks §20's evidence layer but not
the adapters. Items 7–8 are refinements. **Item 9 blocks the Alibaba capability profile** and must
be resolved from live docs before that profile is seeded — it is the one row in this pack known to
be unreliable.

**Settled and not open:** Qwen Image 3.0 availability — its current endpoint list names Singapore,
Beijing, Hong Kong, Frankfurt and Tokyo, and **not US Virginia**. Wan 3.0 video does list Virginia.
Confirm alongside item 10 if the creative branch gating is being built, but this is the current
first-party reading.

**Rule for all of the above:** external benchmark records store exact model ID + benchmark
name/version + score + retrieval date + source URL, and never merge into provider capability truth
or pricing (§20). A related-variant score (e.g. Qwen3.8-Flash-**Next**) must never be attached to
`qwen3.8-flash` as if exact (§28.1).
