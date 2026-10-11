# LocAI v6.7 — GEMINI MODERNIZATION + FRONTIER MODEL DISCOVERY + SELF-BUILD RELIABILITY CLOSURE PLAN
## Interactions-first Gemini transport authority · current Gemini 3.8 / Image / Omni / Veo · Sonnet 5.5 real-world model-lifecycle proof · production-path Self-Build verification · local-first state

**Target release:** `v6.7`  
**Package/App version on successful promotion:** `6.7.0`  
**Preferred build mode:** **LocAI Self-Building**  
**Fallback implementation mode:** isolated cloud engineer may implement the same frozen claims if current Self-Build reliability blocks execution; such a build may ship as v6.7 on scope, but does **not** earn the Self-Build benchmark claim until OWNER_SMOKE I passes.  
**Starting source for the Self-Build benchmark:** `LocAI (This Repo)` / registered root `self`  
**Baseline release:** accepted `v6.6.6.9 FINAL RECOVERY REISSUE`  
**Supplied baseline archive:** `LocAI-studio_v6.6.6.9.zip`  
**Supplied archive SHA-256:** `fc54c5fa0ffab917868584d5433d814459a728dfec79b89da16321bd10609ce4`  
**Embedded v6.6.6.9 qualified candidate identity:** 1094 normalized source files · `3b14a96ec53ee935f37efc3d6a57f84b1b342cafdbf414c95e1f68a5ab50cc09`  
**Provider-contract revalidation:** `2026-09-28` · **Owner Addendum A:** `2026-09-29` (§24A — wins on conflict)

> **This is the v6.7 wager.**
>
> LocAI receives its own source through `LocAI (This Repo)` plus this externally authored Build Plan.  
> LocAI must stage a contained copy, plan the work, map the claims, implement the modernization, verify it deterministically, qualify the candidate, repair qualification failures if necessary, and manufacture the candidate package.
>
> If the real owner smokes pass without humans rescuing major implementation work, this release has earned `v6.7`.

> **The release also closes the remaining frontier-model discovery gap exposed by the September 28, 2026 Claude Sonnet 5.5 launch.**
> Provider availability must be detected without being mistaken for LocAI support; discovered models remain unqualified until an exact contract exists; and the existing Model Sweep / New Models / Learn & Integrate path must converge on one honest lifecycle.

> **The release additionally closes the Self-Build reliability gap exposed by Chess Smoke Take 4.**
> A production path may not be called qualified when deterministic tests substitute a different runner at the exact seam under test. Hidden Runtime-II verification must expose receipt-level failure truth, repairs must receive that truth, and critical owner actions must be demonstrably reachable through the real Mission Control lifecycle.

---

# 0. RELEASE PURPOSE

The current Gemini implementation is not obsolete. It is a surprisingly strong hybrid that already contains many of the pieces required for the modern Google API:

- a proven `generateContent` transport used by Interact, Projects, Roundtable and Hub workers;
- an existing Interactions helper used by creative surfaces;
- Google Files upload for video→image and Omni;
- Gemini 3.1 Flash Image with high-resolution output, multi-reference, Search/Image Search grounding and video input;
- stateful Omni editing using `previous_interaction_id`;
- a separate Veo long-running transport;
- modality translation for image/audio inputs;
- pricing, request receipts and model discovery.

The problem is architectural:

> **The choice of Gemini wire is currently made by individual pages/helpers rather than one Gemini transport authority.**

Google's current platform direction makes that increasingly fragile.

As of June 2026, Google documents the **Interactions API as GA and the recommended/default interface for new Gemini development**, while `generateContent` remains supported but is now the legacy interface. New models, multimodal capabilities, tools and agentic features are expected to launch on Interactions first.

Therefore v6.7 does **not** replace every Gemini call with one endpoint.

It creates a Gemini capability/transport authority that knows when to use:

1. **Interactions API** — modern default for text, multimodal, tools, structured output, image and stateful workflows where supported;
2. **generateContent** — explicit compatibility lane for capabilities Interactions does not currently support and for proven legacy fallbacks;
3. **Veo long-running transport** — preserved for Veo 3.1;
4. **Live WebSocket API** — recognized as a separate family but explicitly deferred from this release.

The caller describes the capability it needs.

> **The Gemini transport authority decides how Google must receive it.**

A second, tightly bounded objective is now part of the v6.7 wager:

> **Use Claude Sonnet 5.5 as the first same-day real-world proof that LocAI can discover, qualify, integrate and honestly surface a never-before-known frontier model.**

This does **not** authorize a broad Anthropic redesign. The scoped Anthropic work is limited to:

- repairing discovery/support state so a live provider ID cannot become `supported` merely because it appeared in a provider catalog;
- making the Model Sweep surface consume the same lifecycle truth as New Models / Learn & Integrate;
- preserving provider-returned machine-readable model facts instead of discarding them;
- removing unsafe family-prefix metadata inference for newly discovered Claude IDs;
- implementing the exact Claude Sonnet 5.5 request/profile/pricing contract required for production support;
- deterministic proof that the discovered → qualified → supported transition works without paid provider calls.

If those repairs expose a provider-agnostic lifecycle defect, fix the shared lifecycle abstraction once. Do not turn this into general provider modernization.

A third, tightly bounded objective is now part of the v6.7 wager:

> **Make Self-Build verification and repair evidence trustworthy enough that a serious build can fail usefully instead of failing opaquely.**

This closure is based on the accepted v6.6.6.9 Chess Smoke Take 4 evidence. It is **not** a broad Artifact Runtime II feature expansion. Required scope is limited to:

- qualify the production-composed hidden browser/iframe Runtime-II verification path rather than proving only a substituted VM runner;
- preserve and surface receipt-level failure state/code/reason when a required capability is attempted but does not complete;
- treat missing/skipped/self-test exceptions as distinct verification failures rather than collapsing them into “capability not exercised”;
- feed exact verification evidence into bounded repair tasks so the repair worker fixes the observed mechanism instead of guessing;
- include a safe Runtime-II receipt summary in Hub diagnostics without exporting prompts, secrets or hidden reasoning;
- improve failed-task Worker Report presentation so the full report is obviously reachable and not visually mistaken for truncated data;
- make owner-review gating explicit when a job is blocked before final review;
- add **Inverse Button Honesty / Action Reachability** coverage for the critical Hub/Self-Build owner controls exercised by this lifecycle;
- include the existing **UI / UX Design** specialist in the `Build LocAI from Plan` benchmark crew so UI work can be deliberately owned and implemented rather than falling implicitly to a generic implementer.

Do not add new Runtime-II capabilities, new artifact permission types, general computer-use authority, or a new browser automation framework under this objective.

---

# 1. HARD BUILD RULES

## 1.1 Self-Build is the benchmark path; cloud implementation is a permitted recovery path

The release's **Self-Build benchmark claim** requires the canonical entrance below. If current v6.6.6.9 Self-Build reliability prevents this plan from being executed safely, Ty may authorize an isolated cloud engineer to implement the exact same frozen scope and evidence requirements. That recovery path does not invalidate the substantive v6.7 product release; it simply means the Self-Build benchmark remains unearned until the repaired v6.7 product can pass OWNER_SMOKE I.

Canonical Self-Build entrance:

    Build LocAI from Plan
    → source: LocAI (This Repo)
    → registered root id: self
    → contained staged copy
    → Prepared Repository
    → this frozen Build Plan
    → claim/task mapping
    → owner approval
    → contained implementation
    → deterministic verification
    → Test Bench
    → candidate package

For the Self-Build benchmark, do not use the live LocAI checkout as a writable repository and do not substitute an uploaded ZIP for `self` merely because ZIP intake also works.

For an explicitly authorized cloud-recovery implementation, use the supplied v6.6.6.9 archive as the isolated baseline and preserve its frozen fingerprint/identity; do not claim registered-root Self-Build evidence from that path.

ZIP remains a valid generic product feature; the Self-Build benchmark specifically proves registered-root Self-Building.

## 1.2 Baseline identity is frozen

Before paid planning begins, Build Input Receipt must record:

- source kind: registered root;
- root ID: `self`;
- starting version: `6.6.6.9`;
- source fingerprint;
- Build Plan SHA;
- claim-manifest SHA.

The source fingerprint must match the accepted v6.6.6.9 FINAL RECOVERY baseline identified above.

If the owner has accepted a different v6.6.6.9 candidate after this plan was revalidated, **stop and update the baseline stanza before freezing the plan**.

Do not silently rebaseline.

## 1.3 No provider smoke calls during deterministic validation

The Self-Build itself may use the owner's approved Hub workers to implement this plan.

However the code's validation suites must use:

- request-shape fixtures;
- mock/fake transport senders;
- captured synthetic responses/events;
- local component mounts;
- typecheck;
- production build.

Do not use Google API money merely to make a test green.

Ty runs the real Gemini owner smokes after delivery.

## 1.4 Preserve proven non-Gemini providers — except the scoped Sonnet 5.5 lifecycle closure

Do not refactor xAI, OpenAI, DeepSeek, Kimi, Alibaba, Z.ai, or other provider transports merely to make Gemini abstractions prettier.

Anthropic changes are permitted **only** where required to close the frontier-model lifecycle defect and correctly support Claude Sonnet 5.5. Do not redesign unrelated Claude behavior or older-model pathways.

Shared interfaces may gain fields needed by Gemini or the provider-agnostic model lifecycle only when:

- existing providers remain behaviorally unchanged except for an explicitly required lifecycle correction;
- typecheck/tests prove compatibility;
- no provider-specific behavior is flattened into a fake universal contract;
- a provider catalog ID alone never confers production support.

## 1.5 Local-first remains the product authority

The local transcript, Project state, Gallery bytes, references, artifacts and Hub ledger remain canonical.

Provider-side Gemini state is optional optimization/continuation state, not LocAI's canonical memory.

## 1.6 No scope explosion

Explicitly deferred from this release:

- Gemini Live / 3.8 Live;
- TTS;
- Lyria/music generation;
- Deep Research agents;
- Antigravity;
- Computer Use;
- Remote MCP;
- Roundtable Off/Pinned/On-demand parity;
- Accounts/Provider Ops modernization;
- Alibaba/Qwen/Wan work;
- Jev;
- broader Artifact Runtime II capability expansion (v6.7 includes only the bounded hidden-verification / diagnostics / repair closure defined in this plan);
- broader Gallery/Compare cleanup;
- broader Anthropic/provider transport redesign beyond Sonnet 5.5 and the shared model-lifecycle repair.

Do not add them because Google now exposes them.

## 1.7 Self-Build reliability closure is evidence work, not feature creep

The Chess Smoke Take 4 closure may modify Hub / Runtime-II verification, diagnostics, repair evidence, critical-action reachability tests and the built-in Self-Build crew preset only as required by this plan.

Rules:

- preserve existing owner permission and Runtime-II authority boundaries;
- do not make hidden verification perform real paid provider calls;
- do not weaken fail-closed verification merely to let Chess pass;
- do not accept a self-reported guest capability list as proof when host receipts disagree;
- do not broaden this into general Artifact Runtime II capability work;
- deterministic qualification must exercise the production-composed seam it claims to qualify, or explicitly state the substitution and limit the evidence claim;
- owner-facing “Accept / Accept + Final Review / Reject / Revise” remains gated behind successful deterministic verification; blocked jobs must explain that gate rather than implying the controls are missing.

---

# 2. CURRENT SOURCE AUDIT — WHAT EXISTS TODAY

This section is implementation context and should be verified against the staged source before editing.

## 2.1 `src/utils/gemini.ts` — legacy core transport

Normal Gemini turns currently flow through:

> `/v1beta/models/{model}:generateContent`

This path serves Interact, Projects, Roundtable, Compare and Hub worker turns.

It already supports:

- text;
- inline image/audio parts;
- Google Search;
- Code Execution;
- URL Context;
- File Search;
- custom LocAI app/file functions;
- retries/fallbacks;
- request tracing;
- spend preflight.

This path is proven and must survive as an explicit compatibility transport.

### Current mismatch: generation config

`geminiGenerate()` still emits ordinary caller temperature by default.

Current Gemini 3.8 migration guidance says to remove `temperature`, `top_p`, `top_k` and `candidate_count` for 3.8 Flash and use `thinking_level`.

Current LocAI capability code still broadly treats Gemini as a normal free-temperature provider.

That must become model-family-aware.

### Current mismatch: custom function continuation

The legacy custom-function loop preserves model parts, which is good for thought-signature continuity.

But the normalized function-call shape currently reduces calls mainly to `name + args`, and `functionResponse` does not reliably retain a Google call ID.

Current Google guidance requires `call_id` + `name` on `FunctionResponse` when using `generateContent` with Gemini 3.8.

The compatibility lane must be corrected rather than left subtly broken.

---

## 2.2 `src/utils/geminiInteractions.ts` — creative helper, not a general transport

The existing helper already POSTs Interactions and polls long-running work.

It is currently optimized for creative media:

- images;
- video;
- recursive media extraction;
- Omni/media usage.

It does **not** yet implement the general Interactions contract required by Interact/Projects/Roundtable/Hub:

- text/model-output assembly;
- typed `steps`;
- `thought` steps/summaries;
- `function_call`;
- `function_result`;
- `requires_action`;
- Interactions SSE;
- structured output;
- cancellation/status as one generalized transport.

Do not throw this helper away.

Refactor/generalize it into the canonical Interactions transport and keep media extraction as one consumer.

---

## 2.3 `src/utils/senders.ts` — useful multimodal translation already exists

Shared LocAI content already translates image/audio into Gemini parts.

This is proven substrate.

The modernization should introduce an equivalent Interactions input serializer using the same semantic source objects rather than duplicating media parsing in each page.

---

## 2.4 Interact capability registry currently declares Gemini stateless

The existing capability note deliberately says LocAI uses stateless `generateContent` and does not adopt Interactions' default provider storage.

That was an intentional local-first decision.

Keep the policy goal, but modernize the implementation:

> **Interactions is allowed without provider retention by sending `store:false`.**

Stateful provider continuation is a separate explicit capability.

---

## 2.5 `GeminiImage.tsx` already prototypes transport routing

Current behavior:

- ordinary image work → legacy `geminiImage()` / generateContent;
- Web Search / Image Search / video input → Interactions.

This is the early shape of the correct architecture.

Move the choice out of the page.

### Current privacy mismatch

The existing one-shot Interactions image body does not explicitly set `store:false`.

Google's default is `store=true`.

Therefore one-shot creative requests can currently opt into Google retention unintentionally.

v6.7 must make the local-first default explicit.

---

## 2.6 `GeminiOmni.tsx` is stateful but stale

Current source:

- defaults to `gemini-omni-flash-preview`;
- lists `gemini-omni-1.1-flash` as pricing unknown;
- hardcodes 720p;
- uses Interactions;
- sets `store:true`;
- carries `previous_interaction_id`;
- writes local Gallery lineage.

The architecture is mostly correct for conversational video.

The model/capability authority is stale.

---

## 2.7 Veo uses a separate long-running lane

Current Veo transport uses `predictLongRunning`.

Do not migrate Veo to Interactions merely for architectural symmetry.

Current Google documentation still describes Veo 3.1 as a separate video-generation lane and current feature requirements differ from Omni.

The UI/capability contract is stale; the transport family is not.

---

## 2.8 Model discovery is legacy-wire-centric

`fetchGeminiCatalog()` currently filters provider models based on `supportedGenerationMethods` containing legacy generation methods and then categorizes a subset into chat/image.

That is no longer sufficient as the master model authority once Interactions is primary.

Provider discovery and LocAI integration support must become separate concepts.

## 2.9 Frontier model lifecycle is split and can erase its own discovery

The accepted v6.6.6.9 source contains two partially separate discovery experiences:

- the Account-board `ModelSweepPanel` legacy diff widget; and
- the newer raw-catalog → New Models → Learn & Integrate → qualification lifecycle.

Current implementation defects to repair:

1. `ModelSweepPanel` can discard a Claude catalog `problem` and diff the fallback roster as though it were a successful live response. A failed provider lookup can therefore present an implicitly reassuring “all known” state.
2. `recordRawCatalog()` can correctly see a new provider ID, but live roster registration later feeds that same ID into `supportedCatalogIds()`. Reconciliation can therefore move a never-qualified ID from `new` to `supported` merely because the provider returned it.
3. The Anthropic catalog reader currently retains mainly `id` / `display_name` even though the Models API exposes richer machine-readable model facts such as capabilities, release time, maximum input tokens and maximum output tokens.
4. Unknown Claude IDs can inherit fallback metadata through family-prefix matching. A newly released model must not borrow an older model's exact contract merely because one ID prefixes the other.

These are not cosmetic widget bugs. They violate the lifecycle rule:

> **Discovery ≠ support.**

The repair belongs in this release because §13 already makes discovery/support separation part of the Gemini modernization and Sonnet 5.5 supplied the first real-world acceptance case.

## 2.10 Chess Smoke Take 4 exposed an unqualified production verification seam

The accepted v6.6.6.9 owner smoke produced a valid, openable Chess artifact whose HTML, JavaScript, manifest and owner-preview bootstrap all worked, but hidden deterministic verification failed twice on the same requirement:

> `Runtime II bridge: not exercised through the host bridge: model.invoke.`

Source / evidence audit established:

- the generated artifact contains a real `window.locaiSelfTest`;
- the self-test resets the game, makes `e2 → e4`, persists state and calls the production `window.locai.invokeModel(...)` path;
- `locai.runtime.json` correctly authorizes `grok-4.7`, structured output and the requested token/spend ceilings;
- the owner preview later opens a real Runtime-II session;
- the production Hub hidden verifier uses the browser/iframe runtime runner;
- retained deterministic release coverage substitutes a VM runtime runner for related Runtime-II / Chess assertions;
- the verifier receives host receipts but collapses most unsuccessful capability outcomes into the same generic “not exercised” detail;
- a missing/skipped self-test can therefore be diagnostically indistinguishable from a denied/failed model invocation;
- the single repair worker received the generic failure, made a plausible timing repair, and failed again with the same opaque message.

This is an **evidence and repair-loop defect**, not permission to weaken Runtime-II verification.

v6.7 must close the distinction between:

> production path actually exercised and proven

and:

> adjacent deterministic substitute passed.

---

# 3. CURRENT PROVIDER-CONTRACT AUTHORITY

This plan was revalidated against current official Google and Anthropic documentation on **2026-09-28**.

The implementation should record dated provider-capability snapshots in docs so a later release can intentionally refresh them.

Primary current Google sources:

- Interactions overview:  
  https://ai.google.dev/gemini-api/docs/interactions-overview
- API versions:  
  https://ai.google.dev/gemini-api/docs/api-versions
- Streaming Interactions:  
  https://ai.google.dev/gemini-api/docs/streaming
- Function calling:  
  https://ai.google.dev/gemini-api/docs/function-calling
- Structured output:  
  https://ai.google.dev/gemini-api/docs/structured-output
- Gemini 3.8 migration/latest model:  
  https://ai.google.dev/gemini-api/docs/latest-model
- Gemini 3.8 model page:  
  https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash
- Image generation:  
  https://ai.google.dev/gemini-api/docs/image-generation
- File input methods:  
  https://ai.google.dev/gemini-api/docs/file-input-methods
- Gemini Omni:  
  https://ai.google.dev/gemini-api/docs/omni
- Gemini Omni model page:  
  https://ai.google.dev/gemini-api/docs/models/gemini-omni-flash
- Veo 3.1:  
  https://ai.google.dev/gemini-api/docs/veo
- Pricing:  
  https://ai.google.dev/gemini-api/docs/pricing
- Models:  
  https://ai.google.dev/gemini-api/docs/models

Primary current Anthropic sources for the scoped frontier-model closure:

- Claude Sonnet 5.5 launch:  
  https://www.anthropic.com/claude-sonnet-5-5
- Claude Sonnet 5.5 model contract:  
  https://platform.claude.com/docs/en/models/sonnet-5-5/overview
- Claude Sonnet 5.5 migration guide:  
  https://platform.claude.com/docs/en/models/sonnet-5-5/migration-guide
- Claude Models API:  
  https://platform.claude.com/docs/en/api/models/list

If official provider docs materially change while implementation is underway, record the contradiction and stop before altering the frozen contract.

Do not silently chase moving documentation mid-build.

---

# 4. THE NEW GEMINI TRANSPORT AUTHORITY

## 4.1 One resolver

Create one source-of-truth resolver, conceptually:

    resolveGeminiTransport(request)

It receives semantic requirements, not page names.

The resolved result should contain enough information to explain and serialize the request, e.g.:

- transport family;
- API version;
- model;
- state policy;
- streaming policy;
- required capabilities;
- fallback reason/eligibility;
- provider-retention status.

Exact TypeScript naming is implementation choice.

## 4.2 Transport families

Use an explicit enum/union equivalent to:

- `interactions`
- `generate-content`
- `veo-long-running`
- `live`

`live` is recognized but not enabled by this release.

Do not encode endpoint decisions as scattered boolean expressions in pages.

## 4.3 Interactions-first rule

For supported modern requests, default to Interactions.

Candidate request classes include:

- text;
- image understanding;
- audio understanding;
- video understanding without generateContent-only metadata requirements;
- document input;
- Google Search;
- Code Execution;
- URL Context;
- File Search;
- custom function calling;
- structured output;
- Gemini image generation/editing;
- Omni.

## 4.4 `generateContent` compatibility rule

Explicitly retain `generateContent` when a request requires a capability Google currently documents as unavailable in Interactions, including:

- `video_metadata` clipping/custom FPS;
- Batch API;
- explicit context caching;
- custom safety settings;
- compatibility behavior that has no Interactions equivalent.

Automatic Python function calling is a provider-SDK concern and LocAI is a TypeScript REST application; still record it in provider capability docs rather than pretending Interactions supports it.

The resolver must provide a human/diagnostic reason for choosing the compatibility lane.

## 4.5 Veo remains distinct

Veo is not an Interactions fallback.

It is a separate explicit family.

## 4.6 No silent transport retry that changes semantics

A failed Interactions request must not silently re-send the same paid logical turn through `generateContent` unless:

- the request is idempotent/safe to retry;
- the fallback is explicitly declared by the resolver;
- cost/telemetry records both attempts;
- the feature semantics are equivalent.

Default behavior for a malformed/unsupported Interactions request is an honest failure, not a hidden second paid request.

---

# 5. INTERACTIONS CORE TRANSPORT

## 5.1 General request serializer

Generalize the existing Interactions helper.

It must serialize LocAI semantic inputs into Interactions input types for:

- text;
- image;
- audio;
- video;
- documents/files where supported;
- function results.

Do not make each page assemble raw Google payloads.

## 5.2 General response parser

Parse typed `steps`, not deprecated generic output hunting.

Support at minimum:

- `model_output`;
- `thought`;
- `function_call`;
- server-side search/tool call/result steps;
- media content blocks where relevant.

Media helpers may use a shared typed parser.

## 5.3 Streaming

Implement Interactions SSE streaming.

The parser must handle the current event flow:

- `interaction.created`;
- `interaction.status_update`;
- `step.start`;
- `step.delta`;
- `step.stop`;
- `interaction.completed`.

Expose incremental model text through LocAI's existing streaming/chunk surface.

Expose tool/thought activity through existing tool/activity UI where appropriate.

Do not render hidden chain-of-thought.

If Google provides a supported thought summary, it may be represented as provider activity/summary under existing UI conventions.

## 5.4 Cancellation and stall behavior

Reuse LocAI's existing cancellation/stall architecture.

Stop must abort:

- active stream;
- polling if the request is asynchronous;
- local continuation loop.

Do not create a second Gemini-only Stop concept.

## 5.5 Function calling

Interactions function calls must preserve:

- function name;
- Google `call_id`;
- arguments;
- interaction ID;
- tool result association.

Function results must return with matching:

- `name`;
- `call_id`.

The continuation must use the correct Interactions shape.

For LocAI's default `store:false` mode, this requirement is stronger than preserving only visible transcript text. Each subsequent request must resend the **full local interaction history**, including every model-generated `thought`, `function_call`, built-in tool call/result step and signature exactly as Google returned it, followed by the matching `function_result` and new user input.

Do not reconstruct signed provider steps from normalized UI text. Preserve the exact provider continuation envelope locally.

`previous_interaction_id` is not available for continuation when `store:false`; it belongs only to explicitly stateful workflows.

## 5.6 Tool execution

Preserve current LocAI tool authority.

Google deciding to request a function does not grant the function more access than it has today.

Existing:

- app tools;
- project/file tools;
- Hub tools;
- egress/permissions;

remain authoritative.

## 5.7 Built-in tools

Map existing Gemini options to Interactions tool shapes:

- Google Search;
- Code Execution;
- URL Context;
- File Search.

Where Google returns typed call/result steps, record them in request outcome/telemetry and surface them through existing tool-event UI.

## 5.8 Structured output support

Add an Interactions response-format schema capability to the core transport.

It must support:

- JSON MIME type;
- JSON schema;
- streaming structured text.

Do not automatically migrate every LocAI planner to structured output merely because the transport can do it.

The capability should exist for callers that need it.

## 5.9 `v1` vs `v1beta`

Core stable Interactions requests should prefer Google's stable `v1` where the required features are GA.

Preview/creative features may resolve to `v1beta` when the provider contract requires it.

API version belongs in the capability/transport result and request receipt.

Do not hardcode all Interactions to `v1beta`.

---

# 6. PROVIDER STATE / PRIVACY POLICY

## 6.1 Default: local-stateless

Normal Interact, Projects, Roundtable and Hub Gemini turns use:

> `store:false`

by default.

LocAI supplies the necessary local conversation/context.

This preserves existing local-first semantics while still using the modern Interactions transport.

## 6.2 Stateful provider continuation is explicit

A request may use:

> `store:true` + `previous_interaction_id`

only when the workflow explicitly opts into provider continuation.

In v6.7 the required production consumer is Omni conversational video.

Do not automatically enable provider state for normal chat simply because Google recommends it for caching.

## 6.3 Retention disclosure

When provider state is enabled, record locally:

- provider interaction ID;
- `store:true`;
- API version;
- provider/model;
- created timestamp;
- documented retention policy snapshot/date;
- local canonical asset/transcript identity.

The UI should not imply Google state is permanent or canonical.

## 6.4 Local reconstruction

For normal text/multimodal surfaces, loss of a provider interaction must not destroy the conversation because local transcript remains authoritative.

Omni may have provider-derived continuation state that is expensive/impossible to reconstruct exactly; local Gallery media and lineage still remain canonical assets.

## 6.5 Local provider-continuation envelope

Local-first does **not** mean stripping provider protocol state down to visible transcript text.

For `store:false` Interactions, LocAI must persist locally the exact provider-generated steps required for stateless continuation, including:

- `thought` steps and their signatures;
- `function_call` steps;
- built-in tool call/result steps and signatures;
- model-output steps;
- the ordering and provider fields required to replay those steps exactly.

This envelope is protocol state, not user-facing canonical memory. The canonical transcript, Project state and assets remain LocAI-owned; the exact provider envelope exists only so LocAI can reconstruct a valid stateless Google request.

Rules:

- do not expose hidden chain-of-thought merely because signed `thought` protocol steps are stored;
- do not mutate, summarize or regenerate signed provider steps before replay;
- keep the envelope keyed to the corresponding canonical local turns;
- when switching supported Gemini models, preserve prior signed steps as Google's current stateless contract requires;
- when continuing a legacy pre-v6.7 chat, serialize canonical visible history for the first modern request, then begin exact Interactions envelope preservation from the first new response onward.

---

# 7. GEMINI 3.8 MODEL CONTRACT

## 7.1 Stable model

Recognize current stable:

> `gemini-3.8-flash`

with current capability metadata.

Do not remove existing lower/previous Gemini models merely because 3.8 is newest.

## 7.2 Thinking level

Introduce Gemini model-family thinking policy.

For 3.8 Flash:

- `low`
- `medium`
- `high`

Default provider behavior is `medium`.

`minimal` is invalid for 3.8 and must never be emitted.

Other Gemini families may expose different supported thinking levels; encode this in model profiles rather than one global Gemini list.

## 7.3 Sampling guard

For Gemini 3.8 requests:

- do not emit `temperature`;
- do not emit `top_p`;
- do not emit `top_k`;
- do not emit `candidate_count`.

The UI must not offer a control that the serializer ignores without explaining why.

## 7.4 Gemini config UI

Update Gemini configuration surfaces so 3.8-family models expose:

> Thinking: Low / Medium / High

instead of ordinary Temperature as the primary reasoning control.

For legacy models that genuinely support temperature, keep it.

The control must respond to selected model capabilities.

## 7.5 Output limits

Respect the current model's output-token capability.

Do not retain a generic artificially low Gemini maximum when the model profile exposes a larger supported value.

Owner-entered limits remain bounded by provider/model support and LocAI safety.

## 7.6 `generateContent` function response compatibility

If the resolver chooses the compatibility transport for Gemini 3.8 custom functions:

- preserve call IDs;
- return `call_id` + `name`;
- preserve thought-signature-related model content as required.

This compatibility lane must be as correct as the Interactions lane.

---

# 8. INTERACT / PROJECTS / ROUNDTABLE / HUB

## 8.1 Interact

Migrate normal supported Gemini Interact turns to the resolver.

Expected default:

> Interactions · store=false · streaming

Keep local transcript canonical.

## 8.2 Projects

Use the same resolver.

Preserve:

- Project file authority;
- prepared/deep-work behavior;
- current tool permissions;
- current local context state.

Do not redesign Projects navigation or file-policy controls in this build.

## 8.3 Roundtable

Use the same Gemini resolver per speaker.

Preserve the current Roundtable collaboration/indexing architecture.

Do **not** bundle the separate Roundtable Off/Pinned/On-demand UI project into this release.

## 8.4 Hub

Gemini workers must use the same transport authority.

Tool calls must preserve Hub containment/write authority.

Mission Control should be able to show real streaming/tool activity from Interactions rather than waiting on one opaque settled turn.

## 8.5 Compare

Do not redesign Compare.

Preserve Gemini as a participant through the new sender/resolver without changing Compare's comparison contract.

## 8.6 Request receipts

Every Gemini turn records at least:

- resolved transport family;
- API version;
- state mode;
- model requested/served;
- streaming mode;
- tools requested;
- provider interaction ID when any;
- usage/cost settlement.

This allows later RCA without reading transport code.

---

# 9. GEMINI IMAGE MODERNIZATION

## 9.1 Route through transport authority

Remove page-owned logic that directly decides:

> normal image = legacy  
> search/video = Interactions

The page describes requirements.

The resolver chooses the wire.

## 9.2 Interactions-first creative path

Current Gemini 3 image models should use the modern Interactions image shape where supported.

Preserve:

- generate;
- edit;
- multiple references;
- Gallery ingestion;
- metadata;
- aspect/resolution controls;
- Web Search;
- Image Search;
- video→image.

The legacy image serializer may remain as compatibility code where needed, but must not remain the page's implicit default solely because it existed first.

## 9.3 One-shot privacy

One-shot image Interactions send:

> `store:false`

unless the workflow explicitly requests conversational provider continuation.

This closes the current accidental provider-storage behavior.

## 9.4 Search grounding

Preserve and validate:

- Web Search;
- Image Search;
- search suggestion rendering;
- grounding metadata.

Do not discard required provider attribution/suggestion UI.

## 9.5 Resolution

Preserve current model-specific output resolutions:

- 0.5K where supported;
- 1K;
- 2K;
- 4K.

Serializer must use provider-valid current values.

## 9.6 Reference fidelity contract

Replace the overly simplistic meaning of `maxRefs` with richer capability metadata.

At minimum model profiles should be able to express current documented fidelity budgets such as:

- Gemini 3.1 Flash Image: up to 10 object references + up to 4 character references;
- Gemini 3 Pro Image: up to 6 object references + up to 5 character references;
- Gemini 3.1 Flash Lite Image: up to 14 object references.

Do not require a giant Reference Builder redesign.

Existing reference sources can default to generic/object role where no explicit character role exists.

The key requirement is that LocAI stops claiming all “14 refs” are equivalent.

## 9.7 Video→image

Preserve support for current supported image models.

Local video remains authoritative.

Google Files is optional egress when required by the API/size contract.

---

# 10. SHARED GEMINI FILE INPUT SERVICE

## 10.1 Generalize the current video uploader

Replace the narrow “Gemini video upload” concept with a shared Gemini file-input authority.

It should decide among:

- inline data;
- Files API upload;
- supported external URI where the caller explicitly supplied one.

Do not force all files into Google's Files API.

## 10.2 Current provider limits

Encode current documented constraints as dated provider capability metadata, including:

- inline payload general limit;
- PDF inline limit where different;
- File API per-file limit;
- temporary File API retention.

Do not scatter numeric limits across pages.

## 10.3 Local-first egress receipt

For every remote file upload, record:

- local source identity;
- MIME/type;
- bytes;
- remote provider;
- Google file URI/name;
- upload timestamp;
- documented provider retention duration;
- feature that required egress.

Gallery/Project/local bytes remain canonical.

## 10.4 Reuse

Within a single job/session, reuse a still-valid Google File reference rather than re-uploading identical bytes unnecessarily when safe.

Do not create a mandatory remote file cache database for this release.

---

# 11. GEMINI OMNI 1.1 GA REFRESH

## 11.1 Default model

Promote:

> `gemini-omni-1.1-flash`

to the default supported Omni model.

`gemini-omni-flash-preview` is deprecated with a documented shutdown date of **2026-09-30** and replacement `gemini-omni-1.1-flash`.

Therefore:

- do not keep Preview as a normal selectable production model in v6.7;
- retain only the minimum legacy metadata/path needed to open historical records or explain migration if required;
- new generations use GA `gemini-omni-1.1-flash`.

## 11.2 Current output controls

Support current GA resolution options:

- 360p
- 720p
- 1080p
- 4K

Preserve aspect/other supported controls according to current docs.

## 11.3 Duration / continuation length

Do **not** encode a universal Omni duration slider merely from the documented output range.

Google currently documents video extension as generating a **3–10 second continuation**, but the public REST examples describe extension through the prompt / task rather than a generic writable duration field.

Therefore:

- expose an explicit duration control only for an Omni task whose current request schema actually accepts one;
- otherwise describe the provider's documented resulting range and record the actual returned duration in metadata when measurable;
- never invent a `duration_seconds`-style parameter because the model is documented to return videos in a range.

## 11.4 Tasks

Support/represent current Omni task families needed by existing product intent:

- text-to-video;
- image-to-video;
- reference-to-video;
- edit;
- extend;
- interpolation where supported by current API shape.

Do not create redundant LocAI spaces for every task if one existing Omni surface can express them cleanly.

## 11.5 State policy

Conversational Omni edit may use:

> `store:true` + `previous_interaction_id`

because stateful continuation is part of the workflow.

Record provider state metadata locally.

A new independent generation begins without previous provider state.

## 11.6 Local lineage

Every Omni result remains an independent Gallery asset with:

- parent/edit lineage;
- provider interaction ID;
- model;
- resolution;
- duration/task;
- source identities;
- cost/usage receipt;
- state mode.

Provider history never replaces Gallery lineage.

## 11.7 Pricing

Update Omni GA pricing authority to the current documented rates.

The UI must no longer label GA 1.1 pricing unknown when LocAI has a dated provider rate.

Video estimates should use current output-token/video-duration semantics and identify estimate confidence.

---

# 12. VEO 3.1 REFRESH — PRESERVE THE WIRE

## 12.1 No transport migration

Keep Veo on its proven long-running video generation transport.

The Gemini resolver recognizes Veo and deliberately chooses that family.

## 12.2 Duration controls

Expose:

- 4 seconds
- 6 seconds
- 8 seconds

with validation.

## 12.3 Constraints

Enforce current documented constraints in shared capability validation:

- reference images require 8s;
- 1080p requires 8s;
- 4K requires 8s where supported;
- extension requires the provider's required duration/input conditions;
- extension output is 720p;
- reference count max 3.

Do not let the UI offer an invalid combination and wait for Google to reject it.

## 12.4 Extension

Preserve the current continuation/extension concept.

Represent the current provider contract truthfully:

> Veo 3.1 extension adds a **7-second continuation**, while the request contract requires the provider's extension-compatible 8-second setting and returns extension output at 720p.

Do not turn extension into a generic arbitrary-duration slider. Keep the user-facing continuation semantics distinct from the provider's request-duration constraint.

## 12.5 Pricing and metadata

Update current model/version pricing and preserve:

- requested model;
- served model if available;
- resolution;
- duration;
- sources;
- native audio;
- estimated/actual spend;
- long-running operation ID.

---

# 13. MODEL DISCOVERY VS LOCAI SUPPORT + SONNET 5.5 CLOSURE

## 13.1 Provider discovery is not integration

Refactor provider catalog handling so LocAI can know:

> provider reports this model available

without implying:

> LocAI has a complete product contract for it.

A live provider response establishes **availability evidence**, not production support.

## 13.2 Raw discovered-model record

Provider discovery should preserve useful machine-readable provider facts when they are returned, without promoting them to unsupported product claims.

The shared discovered record should be able to retain at minimum:

- provider;
- exact model ID;
- display name;
- provider-reported capabilities / generation methods;
- release / `created_at` when supplied;
- maximum input tokens when supplied;
- maximum output tokens when supplied;
- observed availability;
- source endpoint;
- fetched timestamp;
- provider/account scope if availability is account-dependent;
- raw provider facts needed for later qualification.

Unknown or absent values remain Unknown. Do not infer exact limits/pricing/features from a neighboring model family.

## 13.3 LocAI support profile

A separate curated capability profile decides:

- which surfaces expose it;
- accepted input/output modalities;
- thinking controls;
- tools;
- image/video capabilities;
- transport family/API version;
- pricing authority;
- lifecycle status: supported / preview / discovered-only / retired.

Only the curated, qualified support profile can make a model selectable as a production-supported LocAI model.

## 13.4 Live availability must never confer support by itself

Split concepts equivalent to:

- `availableCatalogIds(provider)` — IDs currently reported by provider discovery; and
- `supportedCatalogIds(provider)` — IDs with a LocAI-qualified support profile.

Registering a live provider roster must **not** place every returned ID into `supportedCatalogIds()`.

A new model's valid transition is conceptually:

> unseen → discovered/new → qualification in progress → qualified/supported

or:

> unseen → discovered/new → discovered-only / blocked

It must not become supported merely because the provider returned it twice or because a picker registered the live roster.

## 13.5 Unify Model Sweep with New Models / Learn & Integrate lifecycle

The Account-board Model Sweep must become a view/controller over the same shared discovery records used by New Models and Learn & Integrate.

Requirements:

- one provider sweep writes one canonical discovery result;
- provider lookup errors remain visible and cannot be replaced by a fallback roster that renders as “all known”;
- fallbacks may keep existing supported models usable, but fallback use must be diagnostically explicit;
- a newly discovered ID remains visibly New / Unqualified until qualification succeeds;
- the same record exposes the existing Learn & Integrate action;
- after qualification/integration, that record transitions to Supported without requiring a fake rediscovery;
- the widget distinguishes `live available`, `supported`, `new/unqualified`, `retired/unavailable`, and `provider lookup failed` where those states are known;
- no second model-discovery database is created.

## 13.6 Claude Sonnet 5.5 — real-world frontier-model integration proof

Use the September 28, 2026 Sonnet 5.5 release as the concrete acceptance case.

Qualified production profile must use official current facts, including:

- Claude API ID: `claude-sonnet-5-5`;
- release date: `2026-09-28`;
- context window: `1M` tokens;
- normal max output: `128K` tokens;
- input price: `$2 / MTok`;
- output price: `$10 / MTok`;
- 5-minute cache write: `$2.50 / MTok`;
- 1-hour cache write: `$4 / MTok`;
- cache read: `$0.20 / MTok`;
- adaptive thinking supported and on by default;
- Claude Platform default effort: `high`;
- active lifecycle status, retirement not sooner than `2027-09-28`.

The request contract must encode Sonnet 5.5's breaking changes rather than treating it as a slug swap:

1. `thinking: {type:"disabled"}` is invalid. LocAI's lowest/no-up-front-thinking mode for this model resolves to `thinking: {type:"between_tools"}`.
2. `between_tools` is valid only with `low`, `medium`, or `high` effort. `xhigh` / `max` use adaptive thinking instead.
3. Non-default `temperature`, `top_p`, and `top_k` must not be sent.
4. Forced `tool_choice` of `any` or named `tool` must not be sent. Use `auto`; strict tools may be used where LocAI's schema/path supports them.
5. Read response content by block `type`, not array position.
6. Preserve `thinking` blocks unchanged in tool-use loops, including empty display text plus signature data.
7. Handle current stop reasons required by the migration contract, including `refusal` and `model_context_window_exceeded` where applicable.
8. Keep conversations append-only where required by preserved-thinking semantics; do not rewrite signed historical thinking blocks.

Do **not** let `claude-sonnet-5-5` inherit Sonnet 5 exact metadata merely because its ID begins with `claude-sonnet-5`.

Only after deterministic exact-contract qualification may it enter the static/fallback supported roster and normal production pickers.

## 13.7 Future frontier-model methodology

Sonnet 5.5 is the acceptance case, not a one-off hardcoded exception.

For future unknown models:

- provider machine-readable facts seed the qualification packet;
- source URLs / fetch timestamps are retained;
- missing facts remain Unknown;
- family/prefix similarity may suggest research targets but cannot satisfy an exact contract;
- provider availability never grants UI support by itself;
- qualification generates/updates the curated support profile;
- production support transition is explicit, testable and auditable.

## 13.8 No automatic feature explosion

Do not surface provider capabilities merely because discovery reports them.

For Google specifically, do not surface:

- Live;
- Lyria;
- TTS;
- agents;
- Computer Use;

merely because provider discovery returns them.

They can appear in provider diagnostics/catalog metadata as discovered-only if useful.

For Anthropic, do not expand this release into Computer Use, advisor-tool, or unrelated tool-version modernization unless a currently supported LocAI Sonnet 5.5 path requires the exact compatibility change to function safely.

---

# 14. PRICING / USAGE / TELEMETRY

## 14.1 Dated pricing authority

Update Gemini pricing metadata from current official rates and add the qualified Sonnet 5.5 row to the existing shared provider pricing authority.

At minimum refresh:

- Gemini 3.8 Flash introductory pricing through 2026-12-31 and dated future standard pricing if the pricing authority supports effective dates;
- current Gemini image rates;
- Omni 1.1;
- Veo models actually exposed;
- Claude Sonnet 5.5: `$2 / MTok` input, `$10 / MTok` output, `$2.50 / MTok` 5-minute cache write, `$4 / MTok` 1-hour cache write, `$0.20 / MTok` cache read.

Do not apply an expired promotional rate forever.

## 14.2 Interactions usage parser

Normalize current Interactions usage into LocAI's `UsageReceipt`.

Preserve modality details when Google provides them.

Avoid double counting aggregate and modality-specific totals.

## 14.3 Tool/search cost

Where Google Search/Image Search can incur separately metered queries:

- record observed query counts when provider usage exposes them;
- preserve existing unknown/preflight policy when a cost cannot be safely known under a hard ceiling;
- settle actuals as accurately as provider data allows.

Do not guess that one model request equals one search query.

## 14.4 One settlement authority

Interactions and legacy Gemini must settle through the same LocAI spend/ledger authority.

No second Gemini-only ledger.

## 14.5 Telemetry

Normalized outcomes should retain:

- transport;
- model;
- tool usage;
- state mode;
- latency;
- spend;
- success/failure class.

This becomes useful later for evidence-driven Squad/Planner work.

---

# 15. CAPABILITY AND UI TRUTH

## 15.1 Interact capability registry

Update Gemini's advertised capabilities to match actual production behavior after migration:

- streaming text;
- multimodal;
- tools;
- structured output where appropriate;
- local-stateless state by default;
- explicit provider continuation only where exposed.

Do not claim a capability merely because Google supports it if LocAI has not wired it.

## 15.2 Tool UI

Existing Gemini tool toggles remain, but unsupported combinations should be disabled/explained by selected model/profile.

## 15.3 Thinking vs temperature

Gemini 3.8 UI shows thinking level, not a misleading temperature slider.

Legacy models retain model-appropriate controls.

## 15.4 Transport transparency

Do not turn normal UI into an API debugger.

However Diagnostics/request receipts should make the chosen wire obvious:

> Interactions · v1 · local state

or:

> generateContent · v1beta · explicit-cache compatibility

or:

> Veo long-running

This is invaluable for future RCA.

## 15.5 Self-Build evidence and owner-action truth

Mission Control must make build-state truth actionable rather than merely visible.

Required behavior:

- hidden Runtime-II verification failure details distinguish: self-test missing, self-test skipped, self-test threw, capability never attempted, capability attempted but denied/failed, and capability completed;
- where a host receipt exists, diagnostics and repair evidence preserve at minimum capability, receipt state, safe error code/reason, requested model/target where non-secret, dispatch/complete status, and whether the run used a deterministic stub;
- safe diagnostics never include provider credentials, full prompts, hidden reasoning, or unrestricted user content;
- blocked jobs awaiting a verification decision explain that final owner review controls unlock only after deterministic verification succeeds;
- failed-task Worker Reports preserve full content and provide an obvious expand/open-large affordance without making the inline field appear silently truncated;
- the `Build LocAI from Plan` benchmark crew includes `UI / UX Design` as a write-capable specialist alongside Lead, Engineer / Architect, Implementer, V&V / QA and Scribe;
- critical Hub actions are covered by **Inverse Button Honesty / Action Reachability** assertions: if the UI renders the control, a reachable production handler and valid lifecycle transition must exist.

Critical actions in scope for this release:

- Approve Plan;
- Stop;
- Resume / repair decision;
- Open artifact / preview;
- Accept;
- Accept + Final Review;
- Reject;
- Revise;
- candidate ZIP download after qualification/package readiness.

Do not expand this into a general UI crawler. The assertions may be deterministic production mounts / handler reachability tests over these named controls.

---

# 16. BACKWARD COMPATIBILITY / MIGRATION

## 16.1 Existing chats

Do not break existing local Gemini chat/project/roundtable histories.

On the next turn, serialize canonical local history into the new Interactions stateless request.

No migration of historical messages to provider storage is required.

## 16.2 Existing Omni history

Existing Gallery entries with Omni provider interaction IDs remain readable.

If the old provider interaction is no longer valid, local asset/history still opens normally; provider continuation can fail honestly and offer a new interaction.

## 16.3 Existing settings

Migrate old Gemini temperature settings safely.

Do not silently reinterpret `temperature=0.7` as `thinking_level=medium`.

For a model that no longer supports temperature:

- ignore/remove the obsolete sampling field;
- use provider/model default thinking unless the user explicitly selects a level.

## 16.4 Legacy transport availability

Keep `generateContent` code tested and callable through resolver requirements.

Do not delete it as “old API.”

Google still supports it and documents unique capabilities.

---

# 17. DETERMINISTIC TEST MATRIX

No Google provider calls.

## 17.1 Router matrix

Table-driven tests must prove the production resolver chooses:

- Interactions for standard Gemini 3.8 text;
- Interactions for multimodal audio/image;
- Interactions for supported custom functions;
- Interactions for structured output;
- Interactions for Gemini image modern path;
- Interactions for Omni;
- generateContent for explicit caching;
- generateContent for custom safety;
- generateContent for video metadata;
- Veo long-running for Veo;
- Live request = unsupported/deferred in current product rather than silently routed elsewhere.

Each assertion emits evidence only after the production resolver result is checked.

## 17.2 Interactions request-shape suite

Assert production serializer emits:

- correct model;
- correct input blocks;
- `store:false` by default;
- tools;
- thinking level;
- response format;
- API version;
- no deprecated sampling fields for 3.8.

## 17.3 Stateful and local-stateless interaction suites

Assert explicit provider-state workflow:

- `store:true`;
- previous interaction ID;
- interaction-scoped config resent;
- local lineage preserved.

Assert default local-stateless workflow:

- `store:false`;
- no `previous_interaction_id` continuation;
- initial user input retained locally;
- every model-generated step is replayed exactly as received on the next request;
- `thought` signatures survive round-trip unchanged;
- built-in tool signatures survive round-trip unchanged;
- function-call step plus matching function-result remain ordered and associated;
- normalized visible transcript is **not** substituted for the exact provider continuation envelope.

## 17.4 Streaming suite

Feed captured/synthetic SSE through the production parser:

- interaction created;
- model text deltas;
- thought summary/signature event handling;
- function call argument deltas;
- tool result steps;
- completion usage;
- cancellation.

No test-local parser clone.

## 17.5 Function-calling suite

Interactions:

- call ID captured;
- arguments assembled;
- real LocAI tool authority invoked;
- result returns with matching call ID/name;
- continuation reaches model output.

generateContent compatibility:

- FunctionResponse carries required call ID/name for current model family;
- thought-signature/model parts are preserved.

## 17.6 Surface integration suite

Mount/call real production paths for:

- Interact;
- Projects;
- Roundtable;
- Hub worker;
- Compare preservation.

Prove each arrives at the shared resolver.

## 17.7 Image suite

Production request-shape assertions for:

- plain generation;
- multi-reference edit;
- Search;
- Image Search;
- video→image;
- `store:false`;
- resolution;
- reference fidelity validation;
- grounding suggestion parsing.

## 17.8 Files suite

Prove:

- small input chooses inline when appropriate;
- large/required remote input chooses Files;
- upload receipt records egress/retention;
- identical in-session bytes can reuse valid upload;
- local asset remains canonical.

Fake Files transport only.

## 17.9 Omni suite

Production request-shape assertions:

- GA model default;
- valid resolution;
- duration;
- task;
- `store:true` only for stateful continuation;
- previous interaction ID;
- pricing/receipt;
- local Gallery metadata.

## 17.10 Veo suite

Production assertions:

- correct transport family;
- 4/6/8 duration;
- invalid high-res short-duration blocked locally;
- ref count max 3;
- extension contract;
- 720p extension;
- no accidental Interactions serialization.

## 17.11 Catalog / lifecycle suite

Provider fixtures must cover both Google mixed capabilities and a newly released unknown Claude model.

Prove:

- discovery retains provider truth;
- curated LocAI profile only exposes integrated models;
- legacy `generateContent` method presence is not the only Gemini discovery gate;
- a live unknown ID becomes New / Unqualified, not Supported;
- registering the same live provider roster does not promote the ID to Supported;
- a provider lookup failure cannot fall back to a built-in roster and render as an honest “all known” live result;
- after a qualified exact support profile is installed, the existing discovered record transitions to Supported without a fake rediscovery;
- Anthropic Models API fields such as capabilities, `created_at`, `max_input_tokens` and `max_tokens` survive discovery ingestion when present;
- `claude-sonnet-5-5` cannot inherit Sonnet 5's exact contract through prefix matching.

## 17.12 Pricing/usage suite

Prove:

- current effective rate selection;
- Interactions token settlement;
- image rates;
- Omni video-output settlement;
- search extras/unknown policy;
- no double count.

## 17.13 Claude Sonnet 5.5 exact-contract suite

No Anthropic provider calls. Use production serializer/profile code with fixtures.

Prove:

- exact model ID/profile is selected;
- 1M context / 128K normal max-output metadata is retained;
- Thinking Off / lowest resolves to `between_tools`, never `disabled`;
- `between_tools` accepts low/medium/high and rejects or reroutes xhigh/max to adaptive thinking;
- non-default sampling fields are omitted;
- forced `tool_choice:any` / named `tool` are not emitted;
- tool-loop thinking blocks round-trip unchanged;
- response parser selects blocks by `type`;
- `refusal` / `model_context_window_exceeded` are handled honestly;
- current token/cache pricing settles through the shared ledger;
- earlier supported Anthropic models retain their own model-specific contracts.

## 17.14 Self-Build production-path verification / repair suite

No paid provider calls.

Use the production-composed Hub artifact verification entrypoint and the same browser/iframe runner boundary used by real hidden verification. A VM-only substitute may remain as a lower-level unit test but cannot satisfy this claim by itself.

Prove at minimum:

1. **Successful bridge path**
   - an interactive artifact registers `window.locaiSelfTest`;
   - the self-test performs state read/write and `model.invoke`;
   - deterministic stub host returns a valid structured model result;
   - a completed host receipt is observed;
   - artifact reaches deterministic verification PASS.

2. **Self-test truth**
   - self-test missing → explicit `self-test not registered`;
   - self-test skipped → explicit skipped/not-exercised reason;
   - self-test throws → exact safe exception class/message is retained;
   - none of these collapse into a generic `model.invoke not exercised`.

3. **Receipt failure truth**
   - attempted `model.invoke` denied/failed by a synthetic host policy;
   - verifier reports attempted capability + receipt state + safe error code/reason;
   - diagnostics retain the same safe summary;
   - no prompt body or secret is exported.

4. **Repair evidence**
   - a failed artifact queues a repair with the exact production verification evidence;
   - repair prompt/context contains the specific receipt/self-test reason, not only a generic failure sentence;
   - bounded repair accounting remains unchanged.

5. **Production-path evidence honesty**
   - release evidence identifies which runner executed the assertion;
   - a substituted runner cannot satisfy a claim named as production hidden-browser verification;
   - Test Bench wording reflects the actual evidence boundary.

6. **Critical action reachability**
   - deterministic production mounts prove the named Mission Control owner actions have reachable handlers only in valid lifecycle states;
   - blocked-before-review state explains why Accept / Accept + Final Review / Reject / Revise are unavailable;
   - candidate download is reachable when and only when package readiness allows it.

7. **Crew composition**
   - `Build LocAI from Plan` includes the existing `UI / UX Design` role as a selectable/assigned benchmark crew member without weakening QA/Lead separation of duties.

---

# 18. OWNER SMOKE PLAN

The Self-Build does not call Google for validation.

Ty runs these against the delivered candidate.

## OWNER_SMOKE A — Gemini 3.8 Interactions text

Use Interact.

- model `gemini-3.8-flash`;
- verify normal streaming;
- Thinking = Medium initially;
- no Temperature control sent;
- request receipt says Interactions + API version + local-stateless;
- local chat survives reload.

## OWNER_SMOKE B — multimodal

In a normal supported surface, provide:

- one image or audio source;
- a simple grounded question.

Verify correct answer and receipt says modern Interactions path.

No provider-side state should be enabled for an ordinary turn.

## OWNER_SMOKE C — custom tool

Use a safe local tool/app function.

Verify:

- function request appears as activity;
- tool executes once;
- result returns to same Gemini turn;
- final model answer arrives;
- no malformed call-ID error.

## OWNER_SMOKE D — Google Search

Enable Search on a low-cost query.

Verify:

- search activity/result;
- final answer;
- grounding/search metadata where applicable;
- spend/usage receipt;
- no hidden second provider call.

## OWNER_SMOKE E — Gemini Image

Run at least:

1. plain image generation;
2. reference edit;
3. Search/Image Search generation if desired;
4. optional video→image.

Verify:

- result lands in Gallery;
- search suggestions render when returned;
- metadata includes transport/state;
- one-shot request is local-stateless;
- local bytes canonical.

## OWNER_SMOKE F — Omni 1.1

Low-cost shortest practical generation:

- GA `gemini-omni-1.1-flash`;
- chosen supported resolution/duration;
- verify Gallery result and pricing;
- perform one conversational edit if budget permits;
- verify provider continuation is explicitly stateful and local lineage remains intact.

## OWNER_SMOKE G — Veo

Use the lowest-cost sensible Veo test approved by Ty.

Verify:

- duration options obey contract;
- request uses Veo long-running family;
- result/metadata/spend settle.

This smoke is not required to prove Interactions because Veo is deliberately separate.

## OWNER_SMOKE H — frontier model discovery + Claude Sonnet 5.5

First verify the no-cost lifecycle UI behavior:

- Model Sweep and New Models represent the same canonical model-lifecycle state;
- a successful Anthropic catalog read reports Sonnet 5.5 as live/known after integration;
- provider lookup failure is visibly a failure/degraded sweep, never an “all known” success;
- diagnostics show the exact qualified `claude-sonnet-5-5` support profile rather than inherited Sonnet 5 metadata.

Then, if approved, run one low-cost Interact turn with Claude Sonnet 5.5:

- verify request succeeds;
- use the lowest/no-up-front-thinking UI mode and verify the request contract resolves to `between_tools`, not `disabled`;
- verify no forbidden non-default sampling fields or forced tool choice are sent;
- verify the request receipt identifies the exact model and current pricing authority;
- optionally run one safe tool turn to verify thinking/tool blocks continue without a malformed-history error.

## OWNER_SMOKE I — Self-Build / Runtime-II reliability closure

Use one fresh low-cost Chess vs Grok benchmark job **after** deterministic v6.7 qualification.

Verify:

- artifact creation completes without manual file rescue;
- hidden verification exercises `model.invoke` through the production browser/iframe verification path and reaches PASS;
- if a deliberately synthetic negative fixture is inspected in Test Bench, its receipt-level failure reason is specific rather than generic;
- after PASS the job reaches **Needs your review** and exposes **Accept / Accept + Final Review / Reject / Revise**;
- owner preview opens cleanly without the prior layout/stutter defect;
- play `e2 → e4`;
- owner permission appears as designed;
- Grok returns a move through the real owner Runtime-II session;
- state persists across preview/reload according to the current contract;
- spend/receipt truth settles;
- Worker Report can be expanded to full content;
- diagnostics export contains the safe Runtime-II verification receipt summary but no prompts/secrets.

One successful fresh benchmark run satisfies this owner smoke. Do not rerun repeatedly merely to seek statistical certainty.

---

# 19. SELF-BUILD META-SMOKE

This release is itself the product benchmark.

The release is not accepted merely because Gemini smokes work. It also must demonstrate that LocAI's autonomous build evidence is truthful enough to diagnose and repair failures at the production seam it claims to qualify.

The Build Ledger/Test Bench must demonstrate that LocAI:

1. started from registered root `self`;
2. staged a contained copy;
3. preserved the original source fingerprint;
4. parsed this Build Plan;
5. mapped every required claim to executable work;
6. executed the work through real Hub production paths;
7. ran deterministic verification;
8. repaired qualification failures through the real repair loop if necessary;
9. reached RELEASE;
10. packaged the exact qualified tree;
11. delivered a package fingerprint matching the promoted candidate.

If a human engineer has to manually implement substantial missing scope outside LocAI's Self-Build workflow, the release may still ship but it does **not** earn the v6.7 benchmark claim.

---

# 20. DEFERRED CAPABILITIES — DOCUMENT, DO NOT IMPLEMENT

Google currently exposes many compelling Gemini capabilities.

They are intentionally outside this release.

## Live / 3.8 Live

Separate WebSocket/realtime architecture.

Future project.

## TTS / speech generation

Separate output modality/product surface.

Future.

## Lyria

Music-generation product, not transport cleanup.

Future.

## Deep Research / Antigravity agents

Potentially interesting for Hub later, but would introduce new agent semantics.

Future.

## Computer Use

High-authority action capability.

Belongs with Practical Action Executor governance, not this release.

## Remote MCP

Provider/current model support is not mature enough to justify product work here.

## Roundtable file policy

Off/Pinned/On-demand parity remains a separate next-pass item.

Do not sneak it into the Gemini Roundtable migration.

---

# 21. DOCUMENTATION / RELEASE NOTES

Update current docs after implementation.

At minimum:

- `BUILD_STATE.md`
- new v6.7 Gemini modernization changelog/release notes
- Releases page
- Gemini provider/transport architecture doc
- current capability matrix
- owner smoke checklist

Documentation must explicitly state:

> Interactions is LocAI's modern Gemini default where supported.

> `generateContent` is retained intentionally for compatibility-only capabilities.

> Veo is a separate video transport family.

> normal Interactions are `store:false` by default.

> provider-stateful continuation is explicit and local state remains canonical.

> Live/TTS/Lyria/agents/Computer Use are deferred.

Archive superseded Gemini integration docs if the project convention calls for it.

---

# 22. EXECUTION ORDER

## Phase A — Freeze Self-Build authority

- validate registered root `self`;
- baseline fingerprint;
- bump candidate version to `6.7.0`;
- freeze this Build Plan SHA;
- parse claim appendix;
- Build Input Receipt;
- claim/task coverage.

## Phase B — Transport foundation

- semantic request contract;
- resolver;
- state policy;
- API version policy;
- preserve generateContent and Veo;
- generalize Interactions helper.

Do not touch creative pages before foundation tests prove routing.

## Phase C — Interactions engine

- input serializer;
- typed step parser;
- SSE;
- function calling;
- built-in tools;
- structured output;
- cancellation;
- usage receipt.

## Phase D — Gemini 3.8 model/config

- thinking levels;
- deprecated sampling guard;
- output limits;
- UI config;
- legacy function-call correction.

## Phase E — Work surfaces

- Interact;
- Projects;
- Roundtable;
- Hub;
- Compare preservation;
- request receipts.

## Phase F — Creative

- Image resolver migration;
- store policy;
- refs/search/video→image;
- shared Files service;
- Omni 1.1 GA;
- Veo controls.

## Phase G — Model authority + frontier discovery closure + pricing

- split live availability from qualified support;
- unify Model Sweep with New Models / Learn & Integrate lifecycle state;
- preserve provider discovery errors honestly;
- retain richer provider-returned model metadata;
- remove unsafe new-model family-prefix contract inference;
- qualify and integrate `claude-sonnet-5-5` against its exact current contract;
- capabilities;
- dated Gemini + Sonnet 5.5 pricing;
- telemetry/usage;
- migrations.

## Phase H — Self-Build reliability / evidence closure

- production-composed hidden browser/iframe Runtime-II verifier coverage;
- receipt-aware capability failure reporting;
- explicit missing/skipped/thrown self-test diagnostics;
- exact verification evidence supplied to bounded repair;
- safe Runtime-II receipt summary in Hub diagnostics;
- failed-task Worker Report expansion/presentation;
- blocked-before-review owner-gate explanation;
- Inverse Button Honesty / Action Reachability for critical Hub controls;
- add existing UI / UX Design specialist to the `Build LocAI from Plan` benchmark crew;
- evidence labels must describe the runner/path actually exercised.

Do not perform broad Runtime-II feature work in this phase.

## Phase I — Qualification

- docs/release notes;
- targeted Gemini deterministic suites;
- retained release regression gates;
- typecheck;
- production build;
- Full Release Bench;
- repair loop if required;
- promote;
- package exact tree;
- package fingerprint gate.

No tree edits after final promoted qualification.

---

# 23. STOP CONDITIONS

Stop and surface the exact blocker rather than fake completion if:

- Interactions cannot preserve required Hub/custom-tool semantics without weakening current tool authority;
- Google current API shape contradicts this frozen plan materially;
- normal `store:false` Interactions cannot reconstruct local multi-turn context correctly;
- function-result IDs cannot be preserved through shared LocAI tool abstractions;
- the resolver would require destructive changes to non-Gemini providers;
- creative migration would remove a currently working Gemini feature;
- Veo would need to move off its proven long-running transport;
- pricing cannot be settled without guessing provider usage;
- a live provider catalog cannot be represented as “available but unqualified” without leaking the model into supported production pickers;
- the Sonnet 5.5 exact request contract cannot be implemented without breaking earlier Anthropic model-specific behavior;
- any implementation requires family-prefix inference to claim exact facts for a newly discovered model;
- hidden Runtime-II verification still collapses materially different failure mechanisms into the same generic message;
- production hidden-browser verification claims can only be satisfied by substituting a different runtime runner without an explicit evidence limitation;
- a repair task cannot receive the exact safe verification failure evidence that caused it to be queued;
- critical owner actions render without a reachable production handler / valid lifecycle transition;
- `LocAI (This Repo)` source fingerprint drifts from the accepted baseline before build approval;
- the final packaged candidate differs from the promoted candidate.

Do not narrow a failed claim after implementation merely to get RELEASE.

---

# 24. RELEASE CONTRACT

Successful delivery contains:

1. `LocAI-studio_v6.7.0.zip`
2. final promoted Test Bench run ID
3. baseline v6.6.6.9 FINAL RECOVERY source fingerprint
4. final candidate fingerprint + normalized file count
5. packaged candidate fingerprint + normalized file count
6. explicit MATCH
7. Build Ledger / Self-Build lineage proving registered-root → contained-copy execution
8. concise owner Gemini + frontier-model + Self-Build reliability smoke checklist
9. safe production-path Runtime-II verification evidence summary showing the runner/path exercised

Package hygiene:

- exclude `.git`;
- exclude `node_modules`;
- exclude `.locai`;
- exclude runtime workspaces/caches;
- include built `dist/`.

The release earns **v6.7** as a substantive product milestone when the frozen product claims and owner smokes pass. The stronger **Self-Build benchmark** is earned only when the registered-root Self-Build path also completes and OWNER_SMOKE I passes without human implementation rescue.

---

# 24A. OWNER ADDENDUM A — DECISIONS, FROZEN PRICING, AND STANDING MODEL-INTEGRATION RULE
**Dated 2026-09-29 · supersedes any conflicting text above · frozen before implementation began**

This addendum records owner decisions taken after the baseline audit, and freezes the pricing inputs the plan
referenced but did not state. Where it conflicts with §§0–24, **this addendum wins**.

## A.1 Execution mode (amends §1.1, §19, §24)
This release is implemented by an isolated cloud engineer against the supplied v6.6.6.9 ZIP
(`fc54c5fa0ffab917868584d5433d814459a728dfec79b89da16321bd10609ce4`, candidate identity 1094 files ·
`3b14a96ec53ee935f37efc3d6a57f84b1b342cafdbf414c95e1f68a5ab50cc09`). It is **not** a Self-Build run.
The `selfbuild.gemini.*` claims are therefore **not earned by this delivery**; they remain in the appendix as
`required: true` and are graded `OWNER_SMOKE`/deferred to the first Self-Build run of the finished v6.7 product.
The v6.7 product milestone is earned on scope + owner smokes; the Self-Build benchmark is earned later.

## A.2 Evidence honesty for the browser-path proof (amends §17.14, §1.7)
No headless browser is used. The hidden Runtime-II verifier is exercised through the **real, unmodified
`iframeRuntimeRunner` production code** against a deterministic `linkedom` iframe / `MessageChannel` shim.
Evidence text MUST read **"production runner code · emulated browser/DOM"**. It MUST NOT be described as proof of a
real browser. `OWNER_SMOKE I` remains the sole real-browser proof.

## A.3 Sonnet 5.5 effort lock (amends §13.6)
With `thinking:{type:"between_tools"}` effort is locked for the conversation (a per-message `output_config.effort`
that differs from the in-force level is a provider 400; changing top-level effort also invalidates the prompt cache).
`display`, `budget_tokens`, `block_binding` MUST NOT accompany `between_tools`. If the owner changes effort
mid-thread, LocAI transitions that conversation to **adaptive** thinking and makes the transition visible
(inline notice + request receipt), never silently mutating the request. `xhigh`/`max` always use adaptive.

## A.4 Exact contract beats family inference — ALL paths (amends §13.6, §1.4)
Every family-regex or prefix path able to hand `claude-sonnet-5-5` a neighbour's contract is in scope:
`modelCapabilities.ts` (temperature, thinking, effort ladders), `anthropic.ts` (`fetchClaudeCatalog` prefix match,
`CLAUDE_PRICING` fallback to Sonnet 5), `toolCapabilities.ts` family tests, `exactModelContracts.ts`.
An exact Sonnet 5.5 contract takes precedence. A test MUST fail whenever a family rule serves an ID that has an exact
contract with a different answer. Earlier Claude models keep their own contracts unchanged.

## A.5 Gemini defaults and aliases (amends §7, §15)
`gemini-flash-latest` / `gemini-flash-lite-latest` are **dynamic hot-swapped aliases**, not fixed contracts. They never
inherit a neighbour's sampling/thinking/capability/price rules: sampling and thinking fields are omitted, capability
facts are `unknown`, price is `alias-unresolved` until resolved. Normal production default for chat/worker surfaces
everywhere appropriate is the pinned current stable Flash **`gemini-3.8-flash`**. Image/video surfaces default to the
current supported model for their own modality (never a forced "Flash" id). The per-model capability/profile authority
is the ONLY source of Gemini settings on Interact, Projects, Roundtable, Hub, Compare and creative surfaces; no page
invents Gemini settings.

## A.6 Omni Preview (amends §11.1)
No `.9` hotfix; the baseline is preserved. In v6.7 `gemini-omni-flash-preview` is removed as a normal generation
option; default is GA `gemini-omni-1.1-flash`; minimal legacy metadata remains to open/explain historical records.

## A.7 Standing rule — existing authorities are authoritative
Do not integrate Sonnet 5.5 or modernised Gemini behaviour by scattering model IDs, prices, limits, tools or parameter
rules across pages. Update the shared authorities first: `exactModelContracts.ts` (exact qualified frontier contracts),
`modelCapabilities.ts` (thinking/effort/sampling policy), `toolCapabilities.ts` (hosted-tool availability),
`modelProfile.ts` / `providerProfiles.ts` (modalities, limits, lifecycle, tri-state capabilities),
`modelDiscovery.ts` (discovery/qualification lifecycle), `hubRoster.ts` (qualified selectability), and the canonical
pricing path (`pricingRegistry.ts` / `exactPricing.ts` + the provider source table). `hubModelContract.ts`,
selectors, Hub, Interact, Projects, Roundtable, Compare and creative pages CONSUME these; they do not grow model truth.
No new model registry. No new pricing table. Static/fallback rosters that must exist stay synchronised with the
qualified profile and a parity test enforces it. Exact contracts take precedence over family regex/prefix inference.

**A model is not fully integrated until its exact contract, capabilities/settings, tools, lifecycle/selectability,
pricing, discovery state and effective transport behaviour all resolve correctly through the shared authorities on
every surface that offers it.** These rules MUST be shown inside the New Models widget / popover / Learn & Integrate
workflow.

## A.8 Pricing is a release gate, not metadata (amends §14)
Pricing flows through the one shared authority to every consumer of money: preflight estimates, Hub estimates, spend
chips, token/cost calculators, request receipts, actual settlement, lifetime/global spend, published/model pricing,
creative estimates, cache/search extras. Effective-dated rates are used wherever the provider has promotional/future
pricing. **Standing requirement:** a model cannot become `supported` without a resolvable price; a model must never
silently fall through to a neighbour's rate (unknown stays unknown / `estimated`, never borrowed).

## A.9 FROZEN PROVIDER PRICING (verified 2026-09-29 against the official pages)
Sources: https://ai.google.dev/gemini-api/docs/pricing · https://platform.claude.com/docs/en/models/sonnet-5-5/overview

### Gemini text — USD per 1M tokens, Standard, paid tier
| Model | Input | Output (incl. thinking) | Cache read | Storage /M/hr | Effective |
|---|---|---|---|---|---|
| gemini-3.8-flash · 3.7-flash · 3.6-flash | 0.75 | 3.75 | 0.075 | 0.50 | through 2026-12-31 |
| (same three) | 1.50 | 7.50 | 0.15 | 1.00 | from 2027-01-01 |
| gemini-3.5-flash | 1.50 | 9.00 | 0.15 | 1.00 | — |
| gemini-3.5-flash-lite | 0.30 | 2.50 | 0.03 | 1.00 | — |
| gemini-3.1-flash-lite | 0.25 (audio 0.50) | 1.50 | 0.025 (audio 0.05) | 1.00 | — |
| gemini-3.1-pro-preview ≤200k | 2.00 | 12.00 | 0.20 | 4.50 | — |
| gemini-3.1-pro-preview >200k | 4.00 | 18.00 | 0.40 | 4.50 | whole request |
Search grounding (all Gemini 3.x): 5,000 free requests/month shared across 3.x models, then **$14 per 1,000 search
queries**; billed per individual search query performed (one request may perform several). Maps: same allowance/rate.
Service tiers (Batch/Flex = 50%; Priority = 1.8× on 3.8 Flash) are recorded but **not exposed** by LocAI in v6.7.
`gemini-flash-latest` / `gemini-flash-lite-latest`: **never priced**; follow the resolved model or show alias-unresolved.

### Gemini image
| Model | Input | Text out | Image out /M | Per image |
|---|---|---|---|---|
| gemini-3.1-flash-image | 0.50 | 3.00 | 60.00 | 0.5K 747 tok $0.045 · 1K 1120 tok $0.067 · 2K 1680 tok $0.101 · 4K 2520 tok $0.151 |
| gemini-3.1-flash-lite-image | 0.25 | 1.50 | 30.00 | 1K 1120 tok $0.0336 |
| gemini-3-pro-image | 2.00 (image input 560 tok = $0.0011) | 12.00 | 120.00 | 1K/2K 1120 tok $0.134 · 4K 2000 tok $0.24 |
Web/Image Search grounding on image models: same 5,000 free / $14 per 1,000 queries.

### Gemini Omni 1.1 Flash (`gemini-omni-1.1-flash`; Preview id historical, identical rates)
Input **$1.50/M** (text/image/video/audio) · text+thinking output **$9.00/M** · video output **$17.50/M**.
Video output is billed **5,792 tokens per second of 720p** ⇒ ≈ **$0.1014 / output second at 720p**.
Google publishes **no separate 360p / 1080p / 4K per-second rate** (third-party figures are unofficial and are NOT
frozen). Therefore: **actual settlement = returned usage tokens × published per-token rates**; preflight for a
non-720p request is an **estimate** at the 720p rate with confidence = `estimated` (never presented as exact).
No free tier, no batch discount.

### Veo 3.1 — USD per second of generated video with audio (unchanged from baseline; re-verified)
Standard 720p/1080p $0.40 · 4K $0.60 · Fast 720p $0.10 · 1080p $0.12 · 4K $0.30 · Lite 720p $0.05 · 1080p $0.08 · Lite 4K unsupported.

### Claude Sonnet 5.5 (`claude-sonnet-5-5`, released 2026-09-28)
Input $2 · output $10 · cache write 5-min $2.50 · cache write 1-hour $4 · cache read $0.20 · Batch $1/$5 (per MTok).
1M context (no long-context premium) · 128K max output (300K Batch beta) · text+image → text · adaptive thinking on by
default · efforts low/medium/high/xhigh/max · default effort **high** (API) · reliable cutoff Jun 2026 · active,
retirement not before 2027-09-28 · `between_tools` valid only at low/medium/high.

## A.10 Errata
- §6.5 "legacy pre-v7 chat" is corrected to **"legacy pre-v6.7 chat"** (v7 is reserved for Self-Build graduation).

## A.11 Additional claims (appended to the §25 appendix)
See appendix rows tagged `# addendum-A`.

---

# 25. MACHINE-READABLE ACCEPTANCE APPENDIX

This appendix is the release claim authority.

Every required claim needs its named evidence kinds from real production assertions.

Historical or inherited regression claims cannot satisfy these current claims.

```yaml
release: "6.7.0"
schema: "locai-build-claims-v1"

claims:
  - id: gemini.transport.resolver
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.transport.interactions_default
    required: true
    evidence: [production-callsite, wire-request]

  - id: gemini.transport.generatecontent_fallback
    required: true
    evidence: [production-callsite, wire-request]

  - id: gemini.transport.veo_preserved
    required: true
    evidence: [production-callsite, wire-request]

  - id: gemini.transport.api_version
    required: true
    evidence: [production-behavior, wire-request]

  - id: gemini.interactions.store_false_default
    required: true
    evidence: [production-callsite, wire-request]

  - id: gemini.interactions.stateful_optin
    required: true
    evidence: [production-callsite, production-behavior, wire-request]

  - id: gemini.interactions.step_parser
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.interactions.streaming
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.interactions.function_ids
    required: true
    evidence: [production-callsite, production-behavior, wire-request]

  - id: gemini.interactions.builtin_tools
    required: true
    evidence: [production-callsite, wire-request]

  - id: gemini.interactions.structured_output
    required: true
    evidence: [production-callsite, wire-request]

  - id: gemini.legacy.function_ids
    required: true
    evidence: [production-callsite, wire-request]

  - id: gemini.model.3_8_profile
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.model.thinking_level
    required: true
    evidence: [production-mount, production-behavior, wire-request]

  - id: gemini.model.sampling_guard
    required: true
    evidence: [production-behavior, wire-request]

  - id: gemini.surface.interact
    required: true
    evidence: [production-mount, production-callsite]

  - id: gemini.surface.projects
    required: true
    evidence: [production-mount, production-callsite]

  - id: gemini.surface.roundtable
    required: true
    evidence: [production-mount, production-callsite]

  - id: gemini.surface.hub
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.surface.compare_preserved
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.receipt.transport_truth
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.image.interactions_route
    required: true
    evidence: [production-callsite, wire-request]

  - id: gemini.image.local_state_default
    required: true
    evidence: [production-behavior, wire-request]

  - id: gemini.image.search_grounding
    required: true
    evidence: [production-callsite, production-behavior, wire-request]

  - id: gemini.image.video_input
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.image.reference_contract
    required: true
    evidence: [production-mount, production-behavior]

  - id: gemini.files.shared_service
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.files.egress_receipt
    required: true
    evidence: [production-callsite, artifact]

  - id: gemini.omni.ga_default
    required: true
    evidence: [production-mount, wire-request]

  - id: gemini.omni.current_controls
    required: true
    evidence: [production-mount, production-behavior, wire-request]

  - id: gemini.omni.state_policy
    required: true
    evidence: [production-callsite, production-behavior, wire-request]

  - id: gemini.omni.local_lineage
    required: true
    evidence: [production-callsite, artifact]

  - id: gemini.veo.duration_contract
    required: true
    evidence: [production-mount, production-behavior, wire-request]

  - id: gemini.veo.constraint_validation
    required: true
    evidence: [production-behavior]

  - id: gemini.catalog.discovery_support_split
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.pricing.current_authority
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.usage.interactions
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.local_canonical_state
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.interactions.local_continuation_envelope
    required: true
    evidence: [production-callsite, production-behavior, wire-request]

  - id: model.discovery.live_not_support
    required: true
    evidence: [production-callsite, production-behavior]

  - id: model.discovery.error_honesty
    required: true
    evidence: [production-mount, production-behavior]

  - id: model.discovery.provider_metadata
    required: true
    evidence: [production-callsite, production-behavior]

  - id: model.discovery.frontier_transition
    required: true
    evidence: [production-mount, production-behavior]

  - id: anthropic.sonnet_5_5.profile
    required: true
    evidence: [production-callsite, production-behavior]

  - id: anthropic.sonnet_5_5.thinking_contract
    required: true
    evidence: [production-behavior, wire-request]

  - id: anthropic.sonnet_5_5.tool_contract
    required: true
    evidence: [production-behavior, wire-request]

  - id: anthropic.sonnet_5_5.pricing
    required: true
    evidence: [production-callsite, production-behavior]

  - id: runtime.verify.production_browser_path
    required: true
    evidence: [production-callsite, production-behavior]

  - id: runtime.verify.receipt_diagnostics
    required: true
    evidence: [production-behavior, artifact]

  - id: runtime.verify.selftest_truth
    required: true
    evidence: [production-behavior]

  - id: runtime.repair.exact_failure_evidence
    required: true
    evidence: [production-callsite, production-behavior]

  - id: hub.diagnostics.runtime_receipt_summary
    required: true
    evidence: [production-behavior, artifact]

  - id: hub.action_reachability.critical
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.selfbuild.uiux_crew
    required: true
    evidence: [production-mount, production-behavior]

  - id: selfbuild.gemini.registered_root
    required: true
    evidence: [production-callsite, artifact]

  - id: selfbuild.gemini.original_immutable
    required: true
    evidence: [production-behavior, artifact]

  - id: selfbuild.gemini.product_path
    required: true
    evidence: [production-behavior, artifact]

  - id: release.package_hygiene
    required: true
    evidence: [production-behavior, artifact]

  - id: release.shipped_fingerprint_match
    required: true
    evidence: [production-behavior, artifact]

  # addendum-A
  - id: anthropic.sonnet_5_5.effort_lock
    required: true
    evidence: [production-behavior, wire-request]

  - id: anthropic.family_rules.exact_precedence
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.alias.dynamic_never_inherits
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.defaults.pinned_stable
    required: true
    evidence: [production-mount, production-behavior]

  - id: gemini.authority.every_surface
    required: true
    evidence: [production-mount, production-callsite, production-behavior]

  - id: gemini.authority.fallback_parity
    required: true
    evidence: [production-behavior]

  - id: pricing.every_consumer_shared_authority
    required: true
    evidence: [production-callsite, production-behavior]

  - id: pricing.supported_requires_price
    required: true
    evidence: [production-callsite, production-behavior]

  - id: gemini.pricing.omni_ga
    required: true
    evidence: [production-behavior]

  - id: model.integration.rules_in_learn_and_integrate
    required: true
    evidence: [production-mount, production-behavior]

  - id: runtime.verify.emulated_dom_label
    required: true
    evidence: [production-behavior, artifact]

  - id: smoke.gemini.interactions
    required: true
    resolution: OWNER_SMOKE
    evidence: [production-mount, production-callsite]

  - id: smoke.gemini.multimodal_tools
    required: true
    resolution: OWNER_SMOKE
    evidence: [production-mount, production-callsite]

  - id: smoke.gemini.image
    required: true
    resolution: OWNER_SMOKE
    evidence: [production-mount, production-callsite]

  - id: smoke.gemini.omni
    required: true
    resolution: OWNER_SMOKE
    evidence: [production-mount, production-callsite]

  - id: smoke.gemini.veo
    required: true
    resolution: OWNER_SMOKE
    evidence: [production-mount, production-callsite]

  - id: smoke.frontier_model.sonnet_5_5
    required: true
    resolution: OWNER_SMOKE
    evidence: [production-mount, production-callsite]

  - id: smoke.selfbuild.runtime_reliability
    required: true
    resolution: OWNER_SMOKE
    evidence: [production-mount, production-callsite, artifact]
```

---

# 26. DEFINITION OF DONE

The Self-Build candidate is ready for owner smoke only when all of the following are true:

> Gemini callers request capabilities; one authority chooses the wire.

> Interactions is the modern default where supported.

> `generateContent` remains a deliberate compatibility path, not dead code.

> Veo remains a deliberate separate video path.

> Normal Interactions do not silently store user conversations at Google.

> Stateful provider continuation is explicit and locally recorded.

> Gemini 3.8 uses current thinking/sampling semantics.

> Tools preserve call identity and existing LocAI authority.

> Interactions actually streams through production UI.

> Image, Omni and Veo expose current provider contracts without breaking Gallery/local lineage.

> Provider discovery is no longer confused with LocAI integration support.

> A never-before-known live provider ID remains New / Unqualified until an exact LocAI support contract is qualified.

> Model Sweep, New Models and Learn & Integrate operate on one honest lifecycle truth, including provider lookup failures.

> Claude Sonnet 5.5 is supported through its exact 2026-09-28 request/profile/pricing contract, not Sonnet 5 family inference.

> Default Gemini `store:false` continuation preserves the exact signed provider step envelope locally while LocAI remains canonical.

> Hidden Runtime-II verification qualifies the production-composed browser path it claims to prove, not only a substituted VM runner.

> Failed capability verification reports receipt/self-test truth precisely enough for bounded repair to act on the observed mechanism.

> Critical Self-Build owner actions are reachability-tested and lifecycle-honest.

> `Build LocAI from Plan` can deliberately assign UI work to the existing UI / UX Design specialist.

> Pricing and request receipts explain what wire/model/state actually ran.

> The original LocAI repository was never modified.

> The candidate ZIP is the exact tree Test Bench qualified.

Then hand the package to Ty.

If the owner smokes pass:

> **Welcome to LocAI v6.7.**

If, in addition, the registered-root Self-Build path completes without human implementation rescue and OWNER_SMOKE I passes:

> **The v6.7 Self-Build benchmark is earned.**
