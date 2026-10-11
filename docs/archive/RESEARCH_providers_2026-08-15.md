# Provider Research Notes

**Compiled 12 Aug 2026 · Addendum 15 Aug 2026 (all-provider tool calling, at the end of this file).**
Read the addendum first if the question is about tools, structured outputs, or which endpoint a provider is on — three of the four moved since the 12 Aug pass.

**Compiled 12 August 2026.** Kept in-repo so a future session reads instead of
re-searching. Everything is dated and confidence-rated.

> **Read this before adding any model:** research is not a source of truth.
> Model IDs come from the live catalog. This file records what to look for and
> where the doubt is.

---

## Grok 4.6 — CONFIRMED, live 12 Aug 2026

**Model ID: `grok-4.6`** — verified against xAI's own docs and pricing page.

**Note the dot.** The pattern from `grok-4-5` would suggest `grok-4-6` with a
hyphen. That guess would have been **wrong** and would have failed at runtime.
This is precisely why model IDs are never written from memory.

| Field | Value |
|:--|:--|
| Model ID | `grok-4.6` |
| Input | $2.00 / 1M tokens |
| **Cached input** | **$0.50 / 1M tokens** |
| Output | $6.00 / 1M tokens |
| Higher-context pricing | Different rates above a **200K** context window |
| Regions | us-east-1, us-west-2 |
| Rate limits | 150 req/sec, 50,000,000 tokens/min |
| Artificial Analysis index | 61 (vs 56 for Grok 4.5 High) |

Same price as Grok 4.5 with meaningful gains on coding, terminal, knowledge-work
and agent benchmarks. Positioned for long-running agents and coding.

**Cost-tracking gap:** `costs.ts` has no concept of *cached* input tokens. A
cached token is a quarter the price of a fresh one, so on a long conversation
the app's spend figure will read high. Worth modelling before trusting the
number on heavy chat use.

---

## THE BIG ONE: xAI has moved to the Responses API

Every current xAI example calls **`https://api.x.ai/v1/responses`**. Chat
completions is now listed in the docs sidebar as **"Completions (Legacy)"**, and
there is a dedicated *Migrating to Responses API* guide.

**This is the largest integration question in this file.** Before doing anything
else with the xAI space, check which endpoint `utils/api.ts` calls. If it is
`/v1/chat/completions`, it still works — legacy, not removed — but new
capabilities land on Responses first, and the shapes differ:

- Responses takes `input`, not `messages`.
- It returns an `output` array of typed items (`message`, `function_call`), not
  `choices[].message`.
- Multi-turn tool loops use `previous_response_id` rather than resending the
  whole history.

That last point is a real saving on a long agentic exchange, and it is also a
structural change to how a conversation would be tracked.

**Also on the docs sidebar and previously unmodelled:** a Voice API (TTS, STT,
speech-to-speech, custom voices), Files & Collections with RAG search, a Batch
API, deferred completions, context compaction, priority processing, WebSocket
mode, and Multi-Agent. There is also a *Model Retirement on May 15* migration
page — worth reading before assuming any older ID still resolves.

---

## Tools — the app already has the right toggles

xAI splits tools in two, and the distinction decides who runs what:

**Built-in (server-side).** Execute on xAI's machines, automatically, inside one
request: `web_search`, `x_search`, `code_execution`, `image_generation`,
`collections_search` (RAG), and remote MCP tools.

**Custom (client-side).** Function calling. The model pauses, returns a
`tool_call`, you execute it locally and hand back the result.

The Chat config panel already exposes Web search, X search, Code interpreter and
Image generation as toggles — those map **one-to-one onto the built-in tools**,
so the wiring may largely exist. Verify what `api.ts` actually sends.

**Rules worth knowing before writing schemas:**

- `tool_choice`: `"auto"` (default), `"required"`, `"none"`, or force one by name.
- Parallel tool calls are **on by default**; a single response may contain
  several. Disable with `parallel_tool_calls: false`.
- Max **200 tools** per request.
- A tool's `parameters` root **must** be an object, or an `anyOf`/`oneOf` where
  every branch is an object. Anything else — a scalar, an array, a mixed union —
  is rejected with a `400` naming the tool.
- **Streaming caveat:** a function call arrives whole in a single chunk. It is
  not streamed across chunks, so a UI that assumes incremental deltas needs a
  branch.

---

## Structured Outputs — the highest-value integration for this app

Set `response_format.type` to `"json_schema"` and supply a schema; the response
is **guaranteed** to match it. Tool arguments are always schema-strict (`strict`
is implicitly true, always).

### Why this matters here: Roundtable's jury verdict

The Jury of Peers stance instructs each speaker to end with a
`VERDICT: ... | CONFIDENCE: ...` line, which the app then finds by string
matching. That is a prompt-level convention held together by hope — a model that
phrases it differently, translates it, or wraps it in markdown breaks the parse
silently.

A schema turns that contract into something the API enforces:

    { verdict: string, confidence: number, reasoning: string }

Guaranteed conformance means the verdict strip can render structured fields
rather than regex results, and confidence becomes a real number to sort and
compare by rather than text. **This is the single strongest reason to adopt
structured outputs**, and it is worth doing before adding more Roundtable UI.

### Second use: the archive recipe

Extracting settings from A1111 infotext, or normalising a recipe across
providers, is exactly the "document parsing / entity extraction" case this
feature exists for.

### Schema constraints — enforced

- **Supported:** string, number, integer, boolean, null, enum, const, array,
  object, anyOf, oneOf, allOf (single subschema), `$ref`/`$defs` (non-circular).
- `additionalProperties` **defaults to `false`** and must be set `true`
  explicitly. Easy to trip over.
- Nullable is a type array — `{"type": ["string", "null"]}` — or an `anyOf` with
  null. Fields absent from `required` are optional.
- **Enforced string formats:** date, time, date-time, email, uuid, ipv4, ipv6,
  uri. Others are accepted but not enforced.
- **Guaranteed constraint ceilings:** minLength/maxLength 2,048; minItems/
  maxItems 256; minProperties/maxProperties 64. Beyond these, conformance falls
  back to model behaviour.
- **Best-effort only** (validate yourself if it matters): `not`,
  `if`/`then`/`else`, multi-subschema `allOf`, unlisted formats.
- **Rejected with 400:** empty `enum`/`anyOf`, a property schema of `true`/
  `false`, `maxContains`/`minContains`, `items` as an array (use `prefixItems`).
- **Regex `pattern`** is an ECMA-262 subset. No backreferences, no Unicode
  property escapes, no word boundaries, no lookahead/lookbehind, no inline
  modifiers. `^` and `$` are implicit — the pattern always matches the entire
  string — `.` matches newlines, and capturing groups have no semantic effect.

**Structured outputs combined with tools is Grok 4 family only.** It works with
both server-side agentic tools and client-side functions, so "search the web,
then give me a typed object" is one call.

---

## Grok Imagine Image 2.0 — API CONFIRMED (verified 13 Aug 2026)

**The ambiguity recorded on 12 Aug is RESOLVED. `grok-imagine-image-2.0` is a
real, documented, priced model on the public API.** The earlier "coming soon"
reporting was about the precision-editing toolset, not the model.

**Endpoint:** `POST https://api.x.ai/v1/images/generations` — the same one the
app already calls. No new plumbing; this is a model id plus three parameters.

| Parameter | Values | Notes |
|:--|:--|:--|
| `model` | `grok-imagine-image-2.0`, `grok-imagine-image-quality`, `grok-imagine-image` | |
| `prompt` | string | |
| `n` | integer | batch from one prompt in one request |
| `aspect_ratio` | `1:1` `16:9` `9:16` `4:3` `3:4` `3:2` `2:3` `2:1` `1:2` `19.5:9` `9:19.5` `20:9` `9:20` `auto` | `auto` lets the model choose |
| `resolution` | `1k`, `2k` | |
| `quality` | `low`, `medium` (default `medium`) | **ONLY supported on `grok-imagine-image-2.0`** |
| `response_format` | `url` (default), `b64_json` | |

**Returned URLs are TEMPORARY** — download or convert promptly. The app already
requests `b64_json`, which sidesteps this entirely; keep it that way.

**Pricing (2.0):** text input free; image input $0.01/image. Output —
1K low $0.04 / medium $0.06; 2K low $0.06 / medium $0.08.
**Limits:** 300 RPM, 5 RPS. **Regions:** us-east-1, us-west-2.

**Modalities are `Text, Image -> Image`** — it accepts image input, so it serves
image-to-image and editing, not just generation. Dedicated docs exist for
**Image Editing** and **Multi-Image Editing**, which map onto tabs the app
already has.

**Response metadata** (xAI SDK): `respect_moderation` tells you whether the
image passed moderation, and `model` resolves aliases to what actually ran.
Worth surfacing — a moderated result currently just looks like a failure.

### INTEGRATION NOTE — verify before building

`utils/api.ts` `generateTextToImage` sends `{ model, prompt, response_format, n }`.
The documented shape uses **`aspect_ratio`** and **`resolution`**, not `size`.
In v4.3.2.1 the in-chat `generate_image` executor passes `{ n, size }` with an
`as never` cast, which bypassed the type check — **that call is very likely
sending an ignored parameter and needs verifying against TextToImageOptions
before anything else is built on it.** Flagged as a real defect, not a polish item.

### Precise Edit — what it actually is

The consumer app segments an image into named objects ("bedside table", "table
lamp", "wooden floor") and lets you act on one. The API exposes image editing;
it does not expose that segmentation list. Recreating it means either running
segmentation locally, or prompting for a described region and accepting a
looser result. Worth prototyping as "describe the region" before attempting
real masks — the app already has a mask canvas for the local backends, which is
the closest existing surface.

## Corporate note

SpaceX acquired xAI in **February 2026**. The AI operation markets itself as
**SpaceXAI** and its docs are titled that way; Arena lists its models under that
name. The consumer Grok brand is unchanged, and the app's xAI space naming is
fine as is.

---

## Sunset dates for the capability registries

| Model | Ends | Confidence |
|:--|:--|:--|
| OpenAI Sora v2 API | September 2026 | High |
| Reve public API | 14 August 2026 | High |
| Runway gen3a_turbo | 30 July 2026 (passed) | High |
| xAI "Model Retirement on May 15" | see xAI migration page | Unread — check |

`videoCapabilities.ts` already has a sunset field and `isSunset()`. Sora should
expire itself rather than being removed by hand.

---

## ComfyUI Partner Nodes — the "why not just use Comfy" answer

Formerly "API nodes", now **Partner Nodes**: 60+ nodes across 11+ model families
(Kling, Veo, OpenAI, Runway, Pika and others).

**The catch:** built-in Partner Nodes do not call vendors directly. They route
through `api.comfy.org`, a proxy that replaces vendor pricing with Comfy
credits. Bring-your-own-key covers Runway and Google Gemini, others on request
for Enterprise, enabled per workspace. A third-party extension
(`comfy-api-liberation`) rewrites the proxy URLs to hit vendors directly with
your own key.

**Conclusion:** LocAI's direct-to-vendor calls with the user's own keys are a
genuine differentiator, not a redundancy. Routing the cloud tabs through Partner
Nodes would surrender the property that defines the product.

---

## SUGGESTED SEQUENCE (not scoped, not agreed)

1. **Add `grok-4.6`** to the chat model catalog. Smallest possible change,
   immediate value, same price as 4.5.
2. **Model cached-token pricing** in `costs.ts` so spend stops reading high.
3. **Structured outputs for the Roundtable jury verdict** — replaces string
   matching with an enforced schema. Highest value per unit of work.
4. **Audit the tool toggles** against the built-in tool list; the panel may
   already be sending the right things.
5. **Responses API migration** — largest, most disruptive, best done alone with
   a proper blast-radius check.


═══════════════════════════════════════════════════════════════════════════════

# ADDENDUM — Tool calling across all four providers
**Researched 15 Aug 2026** from live vendor docs. The 12 Aug notes above cover
xAI in depth and remain accurate; this addendum adds OpenAI, Gemini and Kimi,
and records what changed underneath us.

**Confidence note.** Everything below was read from the vendors' own docs on
15 Aug 2026, except where marked OBSERVED (community bug reports). Vendor docs
describe intent; they are not proof the endpoint behaves that way against our
payloads. Verify before building, per §4.1.

---

## THE HEADLINE: all four have converged on the same two-tier model

Every provider now splits tools identically:

- **Server-side / built-in** — executes on the vendor's machines inside one
  request. You send a flag, you get results.
- **Client-side / custom** — the model emits a call, pauses, you execute it
  locally, you hand the result back.

**This is why a single abstraction in LocAI is realistic.** One `ToolSpec` can
compile down to four wire formats, because the semantics are the same. That was
not true eighteen months ago.

The second convergence is **stateful agentic endpoints**, and three of the four
have already moved:

| Provider | Current endpoint | Continuation key | Old endpoint status |
|:--|:--|:--|:--|
| xAI | Responses | `previous_response_id` | Completions = "Legacy" in sidebar |
| OpenAI | Responses | `previous_response_id` | Chat Completions = legacy primitive |
| Gemini | **Interactions** (GA) | `previous_interaction_id` | `generateContent` = legacy |
| Kimi | Chat Completions | none — resend history | current |

**Gemini's move is the one we had not modelled at all.** The Interactions API is
generally available, `generateContent` is titled "Legacy" in Google's own docs,
and there is both a *Migrate to Interactions* guide and an *Interactions
breaking changes (May 2026)* page. `utils/gemini.ts` should be assumed
out of date until checked.

---

## ⚠️ TWO ITEMS THAT NEED ACTION BEFORE ANY BUILD

**1. Kimi retires `kimi-k2.5` and `moonshot-v1` on 31 August 2026.**
New users reportedly cannot access either already. Check what `utils/kimi.ts`
sends and what `CHAT_MODELS` offers. Two weeks of runway at time of writing.

**2. OBSERVED — Moonshot's own documented web-search flow is broken on K3.**
Echoing the tool call's arguments back as a `role: "tool"` message — exactly
what Moonshot's guide instructs — returns
`HTTP 400 {"message":"Invalid request: tokenization failed"}` on `kimi-k3`,
while the byte-identical request succeeds on `kimi-k2.6`. Reported on
Moonshot's own forum ~late July 2026. **If we wire Kimi web search, pin to
K2.6 and re-test K3 before promoting it.** This is a vendor bug, not ours —
do not spend a build chasing it.

---

## Capability matrix

| | xAI | OpenAI | Gemini | Kimi |
|:--|:--|:--|:--|:--|
| Web search | `web_search`, `x_search` | `web_search` | `google_search` | `$web_search` (hybrid) |
| Code execution | `code_execution` | `code_interpreter` | `code_execution` | — |
| RAG over own files | `collections_search` | `file_search` | `file_search` | — |
| Image generation | `image_generation` | `image_generation` | separate API | — |
| Computer use | — | `computer_use` | `computer_use` (preview) | — |
| Shell / patch | — | `shell`, `local_shell`, `apply_patch` | — | — |
| URL fetch | — | — | `url_context` | — |
| Maps | — | — | `google_maps` | — |
| Remote MCP | ✓ | ✓ + connectors | SDK-native | — |
| Custom functions | ✓ | ✓ | ✓ | ✓ |

**Read this matrix as a UI requirement, not just a reference.** Nothing in the
app currently tells the user that Kimi cannot run code or that Gemini can read a
URL directly. Any tool surface we build has to express absence honestly.

---

## OpenAI — furthest ahead on agentic infrastructure

Beyond the table, the Responses API now carries:

- **Skills** — upload and reuse versioned skill bundles in hosted shell
  environments.
- **Tool search** (`gpt-5.4`+) — tool definitions can be declared with
  `defer_loading: true` inside a `namespace`, and loaded into context only when
  the model decides it needs them. Directly addresses the "200 tool definitions
  eat the context window" problem.
- **Programmatic Tool Calling** — the model writes JavaScript that orchestrates
  other tool calls. The difference between twelve sequential round-trips and one
  composed program. **Most relevant single feature to the Roundtable vision.**
- **Apply Patch** — a first-class diff-application tool.

`strict: true` on function schemas is recommended by OpenAI as a default, not an
option. Current flagship in the docs' examples is `gpt-5.6`.

**The Assistants API is fully discontinued in August 2026 — this month.** We do
not use it, but it means any pre-2026 OpenAI example found online is wrong.

---

## Gemini — two traps that will bite `gemini.ts`

1. **Gemini 3+ always returns a unique `id` on every function call, and it must
   be mapped back** on the corresponding `function_response`. Not optional.
2. **Combining built-in tools with custom functions requires passing back both
   the `id` AND an encrypted `signature`** when history is managed manually.
   The signature appears on thought steps and on every tool call and result step
   for Gemini 3+. In stateful mode (`previous_interaction_id`) the server
   handles both. In stateless mode, omitting the signature invalidates context.

Also: built-in + custom tool combination is **Preview, Gemini 3 series only**.
Structured outputs *with* tools is likewise Preview and Gemini 3 series only.
Function-call arguments can be streamed by setting
`streamFunctionCallArguments: true` in `functionCallingConfig`.

**Streaming asymmetry worth designing around:** xAI delivers a function call
whole, in a single chunk (see 12 Aug notes). Gemini can stream the arguments
progressively. A tool-call UI needs a branch per provider no matter how clean
the abstraction looks above it.

---

## Kimi — the odd one, and the cheapest to support

OpenAI-compatible Chat Completions at `https://api.moonshot.ai/v1`. `tools`,
`tool_choice` (including `"required"`), streaming, JSON mode, vision.

`$web_search` is **not a normal built-in**. Declared as
`{"type": "builtin_function", "function": {"name": "$web_search"}}`. The model
emits a tool call; you return the arguments **verbatim, unmodified** as a
`role: "tool"` message; Moonshot executes the search server-side on the next
turn. No search API on our side.

Two operational notes:
- On K2.5/K2.6, thinking mode must be **disabled** (`extra_body: {thinking:
  {type: "disabled"}}`) for `$web_search` to work.
- **Preserve the complete assistant message, including reasoning history,
  across tool loops.** Keeping only `content` destabilises later turns. This is
  a direct conflict with `stripToolMarkupForWire`-style cleaning — Kimi tool
  loops need an exemption.

K3 exposes `reasoning_effort`. Kimi has no code execution, no RAG, no image
generation — it is a reasoning coprocessor, and the UI should say so.

---

## Implications for LocAI, in priority order

1. **Structured outputs first.** Three of four providers can guarantee a schema.
   The Roundtable jury verdict is currently string-matched out of prose (see
   12 Aug notes). Schemas turn a convention into an enforced contract, and are a
   prerequisite for models handing structured results to each other.
2. **A capability registry, not four call sites.** The matrix above belongs in
   a registry file the way `imageCapabilities.ts` holds image support. Absence
   must be first-class, so the UI can grey out rather than fail.
3. **The slash palette is the natural surface.** `/search`, `/code`, `/browse`,
   `/files`, `/maps` routing to whatever the active provider calls that thing,
   disabled where it does not exist.
4. **Check Gemini before assuming anything.** Of the four, it is the one whose
   API moved furthest since we last looked.

═══════════════════════════════════════════════════════════════════════════════

# ADDENDUM 2 — MCP adoption across our four providers
**Researched 15 Aug 2026.** Written up 16 Aug during the v4.6 build.

## All four speak MCP. The asymmetry is WHERE it runs.

| Provider | MCP support | Runs where | Shape |
|:--|:--|:--|:--|
| xAI | Remote MCP servers as a hosted tool | xAI's servers | You hand them a URL |
| OpenAI | Remote MCP + connectors, `require_approval` per call | OpenAI's servers | You hand them a URL |
| Gemini | SDK-native, automatic tool-calling loop | **Your process** | Local or remote via SDK |
| Kimi | **Client-side only** | **Your machine** | Kimi Code CLI is an MCP *host* |

**Kimi is the odd one, again, and for the same reason as structured outputs.**
The models are demonstrably good at the protocol — K2.7-Code scored 81.1 on MCP
Mark Verified, a suite testing correct tool invocation over MCP. But that is the
*model* being good at MCP-shaped calls, not the *Moonshot API* accepting an
`mcp` server block the way xAI's and OpenAI's do. The integration lives in Kimi
Code, their terminal agent. Three enforce, one participates — the same split.

## The architecture, briefly

MCP is a client/server protocol. A **server** exposes tools, resources and
prompts over a standard schema. A **host** connects and the model calls them as
if native. Two deployment shapes:

- **Remote** — you give xAI or OpenAI a URL; *they* connect from their servers to
  yours. No code on our side. Requires a publicly reachable endpoint.
- **Local stdio** — a process on the user's machine. Where Gemini's SDK and Kimi
  Code sit. Nothing leaves the machine.

## Why this matters to the Roundtable builder plan

**One MCP server could replace four tool integrations.** Instead of writing
`list_files` / `read_file` / `write_file` four times against four schemas, write
it **once** as an MCP server over the project store, and every provider that
speaks MCP gets it.

That server would live in `scripts/dev-local.mjs` — which is exactly where the
verification executor needs to be anyway. **Two earmarked problems, one
solution.**

## The tension to resolve BEFORE building

Remote MCP means xAI and OpenAI connect **from their infrastructure to ours**,
which needs a reachable endpoint and punches straight through the local-first
principle. Local stdio keeps everything on the machine but only Gemini and Kimi
can reach it that way.

There is no configuration that gives all four providers local-only MCP access
today. That is a product decision, not a technical one, and it should be made
deliberately rather than discovered halfway through a build.

**Confidence:** vendor docs and first-party posts, read 15 Aug 2026. The Kimi
finding is inference from where the integration lives (CLI, not API) — worth a
direct check against Moonshot's API reference before committing to it.
