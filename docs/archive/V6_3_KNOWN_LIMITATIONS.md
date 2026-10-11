## v6.3.1 — 10 September 2026

v6.3.1 current limitations and smoke priorities are in V6_3_1_HANDOFF.md. New provider paths were deterministically checked, not live-smoked. Omni 1.1 pricing remains Unknown; grounded totals require query/allowance evidence. Browser visual behavior, provider format/mask/runtime acceptance and Google Files processing require user verification. No OpenAI Responses-backed history store or mandatory xAI Files dependency was introduced.

# LocAI v6.3 — Known Limitations

## Verification boundaries

- No paid provider generation was run in the cloud build. xAI mixed Video Composer combinations, extension entitlement, model availability, and optional Files reuse still need deliberate user-side runtime verification.
- No interactive browser smoke was completed in the cloud build. Compiler/build and pure serialization gates do not prove visual behavior, download permissions, or browser codec support.
- ESLint is not green. The checkpoint baseline contains 221 findings (165 errors, 56 warnings), mostly broad React 19/ESLint 10 migration debt. It is recorded rather than hidden; a sweeping lint refactor is outside this release.

## xAI

- Newer xAI video documentation permits combinations that older reference-to-video documentation contradicted. LocAI can serialize mixed requests, but the exact enabled combinations may depend on provider runtime/model entitlement.
- Continue uses classic Imagine Video because that is the documented extension model. It inherits the source aspect/resolution and is capped at 720p.
- Reference-guided video cannot request 1080p in LocAI; the builder blocks it rather than letting the provider reject an expensive request.
- Files API cache is optional and expiring. It never replaces or deletes authoritative local Gallery bytes.
- Save All-to-folder depends on browser directory-picker support and permission. ZIP remains the portable fallback.

## OpenAI / Gemini / Kimi audit gaps

- GPT Image 2.5, masks, multiple GPT edit sources, and current batch controls are not implemented.
- Sora 2 is near provider shutdown. Current characters, extension, and `/videos/edits` are not implemented; the older remix path remains a compatibility surface only.
- Gemini image does not expose current output-resolution choices, Interactions continuity, Search grounding, or all model-specific reference limits.
- Gemini video remains Veo-based; Gemini Omni Flash, Veo Lite, Veo extension, and 4K controls are not implemented.
- Kimi has no official image/video generation endpoint, so there is intentionally no Kimi generative page.

## Data and grouping

- Result Sets, Edit Sessions, and Reference Sets are local metadata relationships over ordinary Gallery/archive entries. They are not provider-side projects or conversations.
- Edit Session reconstruction depends on surviving Gallery metadata and source bytes. Deleting an underlying entry can leave lineage incomplete.
- ZIP metadata records each output's set index/count, but external apps may ignore embedded or sidecar metadata.
