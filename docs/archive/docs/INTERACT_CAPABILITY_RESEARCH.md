# Interact provider-capability research ledger

**Opened:** v6.6.5, research pass 1 — 17 September 2026.
**Research pass 2 — 18 September 2026.** See "Pass 2" below.

Three columns, never collapsed:

| Column | Authority | How it is filled |
|---|---|---|
| **Provider offers** | First-party API/developer documentation ONLY | Searched, URL recorded, retrieval date recorded. Never inferred from LocAI source. |
| **LocAI transport implements** | LocAI source | Read from our own code, with a file/function pointer. Never inferred from provider docs. |
| **Interact UI exposes** | `utils/interactCapabilities.ts` | Derived: `transportImplements && providerOffers !== false`. |

`UNVERIFIED` means no first-party page was retrieved this pass. It is **not** a
claim of absence, and `interactCapabilities.ts` treats it as `'unknown'`, which
never hides a capability LocAI genuinely implements.

> ⚠️ **Research pass 1 is incomplete and deliberately so.** Two providers were
> verified against first-party docs in this pass (Google, OpenAI). The other six
> carry `UNVERIFIED` in the *provider offers* column. Their *LocAI implements*
> column is complete and verified, because that comes from our own source and
> needed no search. Nothing in v6.6.5 renders from an unverified provider claim,
> so the gap costs accuracy in this document, not correctness in the product.

---

## Verified this pass

### Google / Gemini

| Capability | Provider offers | Source | Retrieved |
|---|---|---|---|
| Inline image input to `generateContent` via `inline_data` / `inlineData` | **YES** | https://ai.google.dev/gemini-api/docs/image-understanding | 17 Sep 2026 |
| Image input by Files API URI (`file_data.file_uri`) | **YES** | https://ai.google.dev/gemini-api/docs/image-understanding | 17 Sep 2026 |
| Streaming generation | **YES** | https://ai.google.dev/gemini-api/docs/generate-content/image-understanding | 17 Sep 2026 |

Docs current-model examples reference `gemini-3.6-flash` / `gemini-3.7-flash`,
both later than LocAI's May-2026 knowledge baseline. Model ids in this repo were
**not** changed on the strength of a docs code sample; model lifecycle is out of
v6.6.5 scope (§41).

**LocAI implements:** inline image input — **YES as of v6.6.5**
(`utils/senders.ts` `geminiParts`, via `makeGeminiSender`). Files-API URI input
— **NO**. Streaming — **NO**; `utils/gemini.ts` `geminiGenerate` settles a whole
response and there is no SSE path in Interact.

**Interact exposes:** image input yes; streaming no; `providerWebSearch`,
`urlFetch`, `fileSearch`, `codeInterpreter` yes via the existing tool registry.

### OpenAI

| Capability | Provider offers | Source | Retrieved |
|---|---|---|---|
| Responses API accepts image input and produces image output in context | **YES** | https://developers.openai.com/api/docs/guides/images-vision | 17 Sep 2026 |
| `image_generation` as a built-in Responses tool | **YES** | https://developers.openai.com/api/docs/guides/image-generation | 17 Sep 2026 |
| Multi-turn image editing, iterative high-fidelity edits | **YES** | https://developers.openai.com/api/docs/guides/image-generation | 17 Sep 2026 |
| Image **File IDs** as input images, not only bytes | **YES** | https://developers.openai.com/api/docs/guides/image-generation | 17 Sep 2026 |
| `previous_response_id` for multi-turn image continuation | **YES** | https://developers.openai.com/api/docs/guides/image-generation | 17 Sep 2026 |
| Chat Completions accepts `image_url` input | **YES** | https://developers.openai.com/docs/guides/vision | 17 Sep 2026 |

Docs reference `gpt-image-2`, `gpt-image-1.5`, `gpt-image-1`, `gpt-image-1-mini`
and mainline `gpt-5.5` / `gpt-5.6`. GPT Image models may require API
organization verification — recorded because it is a real failure mode a user
will hit and should not surface as a generic error (§36).

**LocAI implements:** image input yes (`utils/api.ts` `sendChatMessage` keeps
`image_url` parts on both the chat-completions and Responses bodies); image
generation yes (`openaiGenerateImage` plus the Responses hosted tool);
`previous_response_id` reuse yes, as a cache hint only. Multi-turn conversational
image editing, partial-image streaming, File-ID image inputs and Gallery lineage
— **NO**; these are the Checkpoint Three items in §28.

---

## Not verified this pass (provider-offers column only)

For each of these the *LocAI implements* column below is verified source truth.
The *provider offers* column is `UNVERIFIED` and must be filled from first-party
docs before any UI is built on it.

| Provider | LocAI Interact transport implements (verified) | Provider offers | Highest-value gap |
|---|---|---|---|
| **xAI / Grok** | text, image input, files, streaming, tool-call streaming, citations, function + app tools, image generation and editing via the Responses hosted-tool path | UNVERIFIED | Attachment search / collections behaviour (§11) |
| **Anthropic / Claude** | text, image input (`utils/anthropic.ts` builds image blocks from `image_url` parts), files, streaming, citations, function + app tools | UNVERIFIED | Model lifecycle: retired ids should not be ordinary active choices (§11) |
| **DeepSeek** | text, image input on `-vl` ids only (`buildDeepSeekInput`, images in **user** turns only), streaming (`deepSeekStreamDelta`), function + app tools, hosted `web_search` | UNVERIFIED | Confirm which ids are genuinely vision-capable |
| **Kimi / Moonshot** | text, files, streaming, function + app tools, hosted search with `execution: 'echo'` (model emits a call, Moonshot searches on the next turn) | UNVERIFIED | §11 says re-audit the recommended search contract before touching the legacy `$web_search` path |
| **Z.ai / GLM** | text, files, streaming, function + app tools. **No image input**: `utils/zai.ts` handles images only in `/images/generations` | UNVERIFIED | GLM-V vision input; hosted web search |
| **Alibaba / Qwen** | text, files, streaming, function + app tools (`qwenFunctionTools`, note `QWEN_RESERVED_TOOL_NAMES`). **No image input**: `utils/alibaba.ts` handles images only in the async image-generation service | UNVERIFIED | Qwen-VL / omni multimodal input; web search matrix is regionally contested (see `docs/V6_4_2_DISCREPANCIES` D13) |

---

## Contradictions found and what happened to them

| # | Contradiction | Evidence | Status |
|---|---|---|---|
| 1 | The Gemini **Interact** sender flattened every turn to `parts: [{ text: String(m.content) }]`, discarding image parts — an image_url part stringified to `[object Object]`. The model supported vision, the composer offered the paperclip, the turn was billed, and only the picture was missing. `makeGeminiProjectSender` had converted correctly since v5. | `utils/senders.ts`, Interact sender vs. line ~797 Projects sender | **FIXED** in v6.6.5 (`geminiParts`) |
| 2 | `Chat.tsx` gated the paperclip on `selectedModel.supportsVision` while `onPaste` called `imageFromClipboard` unconditionally — Cmd+V attached an image on models whose paperclip was hidden. Combined with #1, a pasted image on Gemini was accepted by the UI and silently dropped by the transport. | `Chat.tsx` paperclip vs. `onPaste` | **FIXED** — both now read `imageIntakeVerdict` |
| 3 | Qwen and GLM vision: provider offers it on `-vl` / `-v` ids, LocAI's chat transports never serialize an image part. | `utils/alibaba.ts`, `utils/zai.ts` | **RECORDED, NOT EXPOSED.** Deferred to Checkpoint Three. |
| 4 | Gemini streaming: the provider streams, LocAI's Interact path does not. | `utils/gemini.ts` `geminiGenerate` | **RECORDED as `transportImplements: false`** so no loader or Cancel affordance promises tokens. Deferred. |

---

## Provider-state policy (owner decision, v6.6.5)

LocAI's local conversation record is canonical and sufficient to reconstruct
every turn. A provider continuation id (`previous_response_id`,
`previous_interaction_id`, …) is persisted as an **optional optimization hint**,
never as required conversation state. The transport may use it while it is valid
and while the conversation's policy permits, and must always be able to fall
back to locally reconstructed context if the id is missing, expired, deleted,
unsupported or deliberately disabled.

Provider-retained state is never the only copy of tool steps, image lineage,
transcript context or conversation continuity.

**Gemini specifically:** the Interactions API default of `store=true` is **not**
adopted as LocAI policy. Interact uses stateless `generateContent`. Enabling
provider-side retention is a separate, explicit product decision and is recorded
as `providerRetains: 'unknown'` until one is made.

Encoded in `utils/interactCapabilities.ts` `providerStatePolicy`, and asserted by
`tests/v665-capabilities.ts`.

---

## Rules for the next research pass

1. First-party API/developer docs only. Not blogs, not aggregators, not model memory.
2. Record the exact URL and the retrieval date.
3. Cite the exact model/tool page where a capability is model-specific.
4. Conflicting or ambiguous docs → `UNVERIFIED / AMBIGUOUS`. Never guess.
5. Do not infer provider capability from LocAI source, or LocAI implementation from provider docs.
6. A newly discovered provider feature goes in this ledger. It does **not**
   automatically expand v6.6.5 scope.


---

# Research pass 2 — 18 September 2026

Target: close the six `UNVERIFIED` provider-offers rows from pass 1, using
first-party API/developer documentation only.

## Outcome, stated plainly

**Two of six closed. Four remain open.** The rule this ledger runs on — *first
party only; if docs are ambiguous or not retrieved, mark UNVERIFIED rather than
guess* — is what decided this. Searches for xAI, Qwen, Kimi and Z.ai returned
aggregator pages, SDK wrappers, community skill listings and third-party
comparison tables. Those are not authorities for this column, so promoting them
would have produced a ledger that *looked* complete and was not.

These four rows are **unfinished research**, not absent capability and not
deferred scope. `'unknown'` in `interactCapabilities.ts` neither hides nor
asserts a capability, so nothing in the product renders from the gap.

### Closed in pass 2

#### Anthropic / Claude — **VERIFIED**

| Capability | Provider offers | Source | Retrieved |
|---|---|---|---|
| Image input, base64 source | **YES** | https://platform.claude.com/docs/en/build-with-claude/vision | 18 Sep 2026 |
| Image input, **`url` source** | **YES** | https://platform.claude.com/docs/en/build-with-claude/vision | 18 Sep 2026 |
| Image input, **Files API `file_id` source** | **YES** | https://platform.claude.com/docs/en/build-with-claude/vision | 18 Sep 2026 |
| PDF as a `document` block (url, base64 or `file_id`); all active models | **YES** | https://platform.claude.com/docs/en/build-with-claude/pdf-support | 18 Sep 2026 |

Docs note image-before-text ordering gives better results, and that on Amazon
Bedrock and Vertex AI only base64 sources are available. Neither changes LocAI's
direct-API path; both are recorded because they would matter to a cloud route.

**LocAI implements:** base64 **and (new in v6.6.5) `url`**. `file_id` and native
PDF `document` blocks: **NO**.

**Correction shipped (§31):** `utils/anthropic.ts` matched *only* a `data:` URI,
so a hosted `http(s)` image was silently dropped while the turn was still sent
and billed — the same defect class as the Gemini Interact sender in §11, in a
different file. The `url` branch now exists.

**Recorded, not built:** `file_id` image sources and native PDF `document`
blocks are offered and unimplemented. Per the scope-freeze rule they go in this
ledger and do **not** automatically become v6.6.5 work.

#### DeepSeek — **PARTIAL / AMBIGUOUS**

| Capability | Provider offers | Source | Retrieved |
|---|---|---|---|
| Tool calls (`tools`, `tool_choice`, `tool` messages, `tool_call_id`) | **YES** | https://api-docs.deepseek.com/ | 18 Sep 2026 |
| Streaming (`stream: true`, SSE, terminating `[DONE]`) | **YES** | https://api-docs.deepseek.com/ | 18 Sep 2026 |
| JSON output (`response_format`) | **YES** | https://api-docs.deepseek.com/ | 18 Sep 2026 |
| Context caching on disk | **YES** | https://api-docs.deepseek.com/news/news0802 | 18 Sep 2026 |
| Thinking mode (`reasoning_content`; temperature/top_p have no effect) | **YES** | https://api-docs.deepseek.com/ | 18 Sep 2026 |
| **Image input / vision** | **AMBIGUOUS** | the official docs index lists no vision page | 18 Sep 2026 |

The docs index enumerates first call, models & pricing, tokens, rate limits,
error codes, thinking mode, multi-round conversation, FIM beta, JSON output,
tool calls, context caching and the endpoint map. **No vision page appears.**
Absence from an index is not a documented `false`, so image input stays
`'unknown'`: LocAI's `-vl` handling in `buildDeepSeekInput` is neither
contradicted nor confirmed. **Owner confirmation wanted** before either
withdrawing or asserting it.

Also recorded: DeepSeek's own guide warns `deepseek-chat` function calling could
loop or return empty replies in an earlier version. Worth knowing before
treating a failure as a LocAI bug.

### Still open — first-party page NOT retrieved in pass 2

| Provider | Status | What the next pass needs |
|---|---|---|
| **xAI / Grok** | UNVERIFIED | Grok API image input and hosted-tool contract, from the xAI docs site |
| **Alibaba / Qwen** | UNVERIFIED | Model Studio / DashScope page for `qwen3-vl-*` image input, on the international endpoint |
| **Kimi / Moonshot** | UNVERIFIED | the currently recommended search-tool contract, to settle the legacy `$web_search` path (§11) |
| **Z.ai / GLM** | UNVERIFIED | GLM-V image input; hosted web search |

Their *LocAI implements* column stays fully verified from our own source, so the
gap is in what the providers claim, not in what we do.

## What changed in the product because of pass 2

1. Claude hosted-image URLs are no longer dropped (`utils/anthropic.ts`).
2. `PROVIDER_OFFERS` gains verified `anthropic` and `deepseek` rows.
3. Nothing else. Newly discovered capabilities — Claude `file_id` images, Claude
   native PDF blocks, DeepSeek context caching and thinking mode — are recorded
   here and are **not** v6.6.5 implementation work.


---

# Research pass 3 — 18 September 2026 (owner-supplied)

Superseded passes 1 and 2 for the *provider offers* column. The owner supplied
`LocAI_v6_6_5_INTERACT_PROVIDER_CAPABILITY_RESEARCH.md`, a first-party audit of
all eight providers dated 2026-09-18 with source URLs and access dates. All six
previously `UNVERIFIED` rows are now closed. `PROVIDER_OFFERS` in
`utils/interactCapabilities.ts` encodes that matrix.

## What the WIRE said, once we checked it

Rule 2 of that document — *source/code/tests establish `transportImplements`* —
produced the most useful finding of Checkpoint Three.

`tests/v665-cp3.ts` drives the real `sendChatMessage` with an image part and
inspects the outgoing request body. Result:

| Provider | CP1 believed | Wire truth (CP3) |
|---|---|---|
| Alibaba / Qwen | no image transport | **carries the image** |
| Kimi / Moonshot | no image transport | **carries the image** |
| Z.ai / GLM | no image transport | **carries the image** |

**CP1 was wrong about all three, and wrong in a specific way worth recording:**
it read `utils/alibaba.ts` and `utils/zai.ts`, saw image handling only in their
`/images/generations` helpers, and concluded the Chat path dropped images. It
never checked the Chat path, which goes through the OpenAI-compatible sender and
carries `image_url` parts unchanged. Reading a helper is not reading the wire.

CP1's *decision* was still right — it refused to expose what it could not prove.
The lesson is about the evidence, not the caution.

## The anti-flattening row

**DeepSeek hosted built-ins are a documented `false`, not an absence.** Its docs
state `web_search`, `file_search`, `code_interpreter`, `computer_use` and `mcp`
are ignored: a request carrying them succeeds while silently doing nothing, so
the owner pays for a turn that quietly skipped the tool. `providerOffers: false`
blocks exposure, and the refusal gets its own sentence — saying "we have not
built it" would be false and would invite someone to build it.

DeepSeek Responses is also stateless: no `previous_response_id`, no stored
conversation, `store` unsupported.

## Gemini streaming — attempted, reverted, recorded

An `onDelta` option and a `:streamGenerateContent?alt=sse` endpoint were written
and **removed before shipping**. Every Gemini request passes through
`inferenceFetch`, the shared observability, budget and cost-estimation gate,
which parses a JSON body. Pointing it at SSE does not produce a stream; it makes
every Gemini turn fail to parse. Streaming needs `inferenceFetch` to grow a
streaming mode — a change to the path every provider shares, not a §30 tweak.
`gemini.ts` carries the reason where the next engineer will look for it, and the
registry keeps `streamingText: transportImplements: false` so nothing promises
tokens that are not coming.


## v6.6.5.2 wire status (2026-09-19)

- DeepSeek hosted `web_search`: not serialized. Docs: built-ins ignored.
- Qwen Web Search: `enable_search: true` on OpenAI-compatible chat/completions (DashScope compatible-mode). File Search deferred (knowledge-base ids not in LocAI).
- Z.ai Web Search: `tools[{type:web_search, web_search:{enable, search_engine:search-prime}}]` on `/api/paas/v4/chat/completions`. Remote MCP deferred (client SSE, not shared tools[] MCP).
- Kimi streaming: production completions sender still `stream: true`.
- Gemini: unchanged, modernization deferred.
