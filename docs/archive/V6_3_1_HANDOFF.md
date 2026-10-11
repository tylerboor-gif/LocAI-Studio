# LocAI Studio v6.3.1

Built from Ty’s complete, smoke-tested `LocAI-studio_v6_3.zip`, not a checkpoint or reconstructed old release. Original upload preserved. This release extends the working xAI pathways without restructuring Video Composer, Quick Edit/session navigation, Projects or Hub.

## Implemented

- One title Tips trigger, active-surface ownership, no duplicate GenerationShell title; Composer-specific guidance.
- Edit Session floating glass composer, scoped prompt controls, per-node historical prompt/settings/lineage/helper guidance, independent archive and deduplicated single-result download, shared generation loader.
- Composer six-second default/slider, exact prompt/history scope, ordered multi-Set flattening, seven distinct images/three shared voices, inherited/manual voice tags and provenance, shared result actions.
- Continue reads source dimensions/duration and archives derived output resolution; Video Edit accepts local/base64 input, enforces 8.7 seconds, preserves inherited settings and includes classic video input cost. Capture Frame remains available contextually, not permanently in Generate navigation.
- Star/Favorites membership is reconciled and related changes are atomic. Favorites is a protected system collection; ordinary memberships survive unstar.
- Reference Builder subscribes to Collection changes; Sets no longer target a video model. Multi-file drop/Browse tray blocks overflow. Audition dialogue caches by exact voice/text, with billed synthesis only on cache miss.
- Account Widget Board measures content and allocates small row spans; resize increments are one of twelve base columns. Existing order/span data is retained.
- GPT Image 2.5 Flare/Sunburst, model quality gates, multiple outputs/Result Sets, additional edit images, optional mask, background/format controls, reported-token receipts. Sora creation is guarded after 24 September; Gallery history remains readable.
- Gemini model-aware resolutions, multi-reference inputs, grounded image and video-to-image Interactions paths with explicit Google Files egress, search suggestions/attribution, independent image archives/Result Stage. Veo adds Lite, 4K gates and extension of generated results. Omni is a separate conversational video workspace with optional provider continuation IDs in archived settings.

## Provider truth and amendments

Reference Sets remain Collection recipes, never a second store. `originSurface` is optional for old entries and exact for new generations; history uses it before legacy provider/mode fallback. Saved prompts belong to the initiating tab, not the transport mode. Result Sets and sessions remain metadata over independent Gallery assets.

OpenAI 2.5 rates: $5/M text input, $1.25/M cached text, $8/M image input, $2/M cached image, $30/M image output. Preflight stays Unknown; the Image 2 consumption calculator is not reused. Modality/cache splits determine Derived versus Estimated receipts. See [Flare](https://developers.openai.com/api/docs/models/gpt-image-2.5-flare) and [Sunburst](https://developers.openai.com/api/docs/models/gpt-image-2.5-sunburst).

Google’s current [image guide](https://ai.google.dev/gemini-api/docs/image-generation) now allows video-to-image for **Flash Lite as well as Flash Image**, superseding the frozen brief’s Flash-only statement. Lite still exposes **1K only**; Flash Image exposes 0.5K/1K/2K/4K. Reference role/count recommendations remain provider-specific; 14 total does not imply interchangeable roles or guaranteed identity fidelity.

The current [Omni guide](https://ai.google.dev/gemini-api/docs/omni) has moved to `gemini-omni-1.1-flash` and documents newer extension/interpolation capabilities. The brief’s universal “Omni cannot extend/interpolate” statement is therefore no longer provider truth. **LocAI intentionally does not add those controls in this release.** The requested Preview and current 1.1 are selectable separately; current [pricing](https://ai.google.dev/gemini-api/docs/pricing) names Preview, so its $1.50/$9/$17.50 per-M modality rates are not silently applied to 1.1. 1.1 stays Unknown pending matching price evidence.

Flash Image output estimates: $0.045/$0.067/$0.101/$0.151; Lite 1K $0.0336. Full reported modality usage takes precedence. Google Search is $0.014 per query after the shared allowance; query count and account allowance cannot be inferred from one checkbox. Grounded preflight/partial billing remains Unknown rather than claiming a complete bill. Veo Standard/Fast/Lite rates are resolution-aware; Lite rejects 4K/extension/references and extension is 720p-only. See [Google pricing](https://ai.google.dev/gemini-api/docs/pricing) and [Veo](https://ai.google.dev/gemini-api/docs/veo).

## Validation boundary

Targeted deterministic contracts, Imagine Wire Lab, mocked xAI Files and Veo Wire were run. Some UI contracts are source-level assertions, not rendered-browser tests. The final gate log is `V6_3_1_TEST_RESULTS.txt`. No paid provider calls, real-browser/API smoke, broad lint campaign or provider-transport cleanup were performed.

User smoke priorities: KeepAlive Tips switching; Favorites after restart/import; narrow Account masonry; branch history/download behavior; ordered multi-Set voices; local Video Edit and derived Continue output; GPT 2.5 masks/n/formats; Gemini Files/search attribution; Veo Lite/4K/extension; Omni initial/follow-up/upload flows. Provider availability, regional restrictions, response schema variations and actual billing still need those checks.

Responses-based OpenAI continuation is not made a dependency of local Edit Sessions. Omni continuation IDs are optional request helpers; archived video bytes remain usable without them. Remote Files processing and provider interaction retention may expire. Search suggestions are rendered in a script-disabled sandbox. WebP does not gain a new embedded metadata format here; authoritative full provenance remains in Gallery/settings.

## Delivery and resume

The full ZIP includes source, project docs, production output and the build ledger; dependency/cache directories and Git internals are excluded. Checkpoints 01 and 02 preserve prior safe boundaries. Resume from the delivered current tree or its latest commit, never from v6.2.1 or checkpoint 02 of the old v6.3 build.
