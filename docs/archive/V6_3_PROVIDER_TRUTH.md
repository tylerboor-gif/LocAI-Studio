## v6.3.1 — 10 September 2026

v6.3.1 supersedes the applicable capability/pricing statements below. GPT 2.5 is selectable; Sora creation is date-guarded. Gemini Flash Lite now documents video-image but remains 1K-only. Omni Preview pricing must not be applied to current Omni 1.1. Current details and sources: V6_3_1_HANDOFF.md. The older v6.3 audit below is retained as historical evidence, not current test results.

# LocAI v6.3 — Generative Provider Truth

**Verified against official documentation:** 10 September 2026 (UTC)  
**Scope:** generative image/video surfaces only. This is a dated contract snapshot, not a promise that provider availability will never change.

## xAI Imagine

Official sources: [image generation](https://docs.x.ai/developers/model-capabilities/images/generation), [image editing](https://docs.x.ai/developers/model-capabilities/images/editing), [multi-image editing](https://docs.x.ai/developers/model-capabilities/images/multi-image-editing), [video generation](https://docs.x.ai/developers/model-capabilities/video/generation), [video extension](https://docs.x.ai/developers/model-capabilities/video/extension), [Files](https://docs.x.ai/developers/files/managing-files).

- `grok-imagine-image` 2.0 is the current default. Quality is `auto`, `low`, or `medium`; Auto currently resolves differently for generation and editing, so LocAI stores the requested value rather than pretending it is a fixed quality.
- Image 2.0 accepts 1–10 outputs and up to five edit-source images. LocAI's new builders preserve the existing proven single/edit pathways and add multi-source serialization beside them.
- Current image ratios include `auto` and the portrait/landscape ratios exposed by LocAI. Resolution is 1K or 2K where supported.
- `grok-imagine-video-1.5` supports 1–15 seconds, first and last frames, up to seven reference images, up to three preset voices, native audio or `generate_audio=false`, and media-led requests whose prompt may be omitted. Reference-guided requests are capped at 720p; supported 1.5 text/image paths may use 1080p.
- Current general video documentation permits combined media inputs. LocAI serializes those combinations, but mixed Composer combinations remain a deliberate paid runtime-verification case because older xAI reference-video documentation has contradicted the newer general guide.
- **Continue is not image-to-video.** It uses the dedicated classic-model `/v1/videos/extensions` endpoint with the whole source clip. Input clips are 2–15 seconds; requested extension is 2–10 seconds; aspect and resolution are inherited, with output capped at 720p.
- Classic Imagine Video remains required for extension and remains selectable. LocAI does not infer provider retirement before xAI retires it.
- xAI Files is optional remote cache/storage only. Its allowed TTL range tops out at 30 days. LocAI requests 30 days, reconciles paginated remote state, and falls back to ordered local Gallery bytes when any cached file is absent or near expiry.

## OpenAI

Official sources: [image generation](https://developers.openai.com/api/docs/guides/image-generation), [video generation](https://developers.openai.com/api/docs/guides/video-generation).

- Current image docs lead with GPT Image 2.5 variants. LocAI v6.3 still exposes its proven GPT Image 2/1.5/1/mini path, one output and one edit source. GPT Image 2.5 quality tiers, masks, multiple edit sources, and larger batches are audited gaps, not silently claimed features.
- Adding 2.5 is not a label-only model-list edit: quality values and cost controls differ. It is deferred to a provider-focused build.
- Sora 2 and the Videos API are scheduled to shut down on 24 September 2026. LocAI retains the existing create path and visible sunset warning for users who still have access.
- LocAI's Sora remix path is behind the current API, which directs edits to `/v1/videos/edits`. Characters, extension, and current video edits are not implemented. Broadening this surface days before shutdown would add risk without a durable product path.

## Google Gemini

Official sources: [image generation](https://ai.google.dev/gemini-api/docs/image-generation), [video overview](https://ai.google.dev/gemini-api/docs/video), [Veo 3.1](https://ai.google.dev/gemini-api/docs/veo), [models](https://ai.google.dev/gemini-api/docs/models).

- Current Nano Banana families include Gemini 3.1 Flash Image, 3.1 Flash-Lite Image, and 3 Pro Image. LocAI exposes these families through the proven `generateContent` path.
- Official current image capabilities exceed LocAI's UI: model-dependent 0.5K/1K/2K/4K output, up to fourteen references, multi-turn editing, Interactions continuity, and Search grounding. LocAI currently produces one result, does not expose output resolution, and does not persist provider-side image conversations.
- Google's current video default is Gemini Omni Flash. LocAI v6.3 stays on Veo 3.1 because the existing surface is a Veo long-running-operation implementation; Omni multi-turn video is a future transport, not a picker rename.
- Veo 3.1 produces eight-second video with native audio, supports first/last-frame interpolation, up to three asset references, 720p/1080p/4K subject to model/path restrictions, and extension of Veo-produced clips.
- The official REST body uses `inlineData` for first frame, last frame, and asset references. v6.3 fixes LocAI's old `bytesBase64Encoded` request envelope and removes the undocumented `style` reference type. A zero-network deterministic test locks the current body shape.
- LocAI exposes 720p/1080p and no Veo extension or 4K control. Fast remains a documented Veo 3.1 model. Lite and Omni are audited gaps.

## Moonshot / Kimi

Official sources: [models](https://platform.kimi.ai/docs/models), [API overview](https://platform.kimi.ai/docs/api/overview).

- Current documented model families are `kimi-k3`, `kimi-k2.7-code`, `kimi-k2.7-code-highspeed`, and `kimi-k2.6`; LocAI's fallback catalog matches them.
- Kimi documents visual understanding, not an image- or video-generation endpoint. LocAI therefore has no Kimi generative surface. That matrix cell is intentionally **not applicable**, not a missing parity feature.

## Release rule

Live catalogs decide what a key can select; current official docs decide what LocAI may claim; deterministic serializers decide what LocAI actually sends. A paid runtime result can confirm entitlement/runtime behavior, but v6.3 performs no paid provider smoke tests.
