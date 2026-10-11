## v6.3.1 — 10 September 2026

v6.3.1: multi-Set Composer capacity is 7 distinct images / 3 distinct inherited+manual voices with no truncation. Image 2.0 destination remains five sources. Video Edit is <=8.7s; Continue source is 2–15s and extension 2–10s. Gemini Lite is 1K; Veo Lite rejects extension/4K/references. Search can issue multiple billed queries. Google Files/interaction retention and regional access are remote constraints, not local Gallery dependencies.

# LocAI v6.3 — Hidden Limits and Guardrails

| Area | Limit / behavior | LocAI treatment |
|---|---|---|
| Image 2.0 batch | 1–10 outputs | Result Set stores each output as an ordinary entry. |
| Image 2.0 edit inputs | Maximum 5 | Builder/UI block incompatible counts; no silent dropping. |
| Image 2.0 quality | `auto`, `low`, `medium` | Requested value is stored; Auto's provider resolution is not guessed. |
| Video 1.5 duration | 1–15 seconds | Capability registry constrains controls. |
| Video 1.5 references | Maximum 7 | Request builder throws above the limit. |
| Video 1.5 voices | Maximum 3 preset voices | Request builder throws above the limit. |
| Reference-guided resolution | 720p maximum | 1080p combination is blocked before network. |
| Classic video combinations | No last frame, voices, or references | Unsupported combinations are rejected deterministically. |
| Continue input | 2–15-second source clip | Whole video is sent to extension endpoint. |
| Continue output | 2–10 seconds; default 6 | No aspect/resolution fields; output inherits and is capped at 720p. |
| xAI Files TTL | 3,600–2,592,000 seconds | LocAI requests 30 days and treats near-expiry entries as unusable. |
| xAI Files listing | Paginated | Reconciliation walks all pages before reusing ids. |
| Veo generation | Fixed 8 seconds on current LocAI path | Cost estimate uses eight generated seconds. |
| Veo asset refs | Maximum 3 | Pure builder throws above the limit. |
| Veo resolution | 720p/1080p exposed | Official 4K exists on eligible models, but is not exposed in v6.3. |
| Browser folder save | Chromium-style directory picker and permission | ZIP is always retained as fallback. |
| Result Set | UI grouping only | No separate asset type/database; entries remain individually usable. |
| Edit Session | Metadata lineage only | No provider conversation and no KeepAlive dependency. |
| Reference Set | Local Collection-backed data | Never requires xAI Files or a remote collection. |

When a provider changes a limit, update the capability registry, deterministic test, visible copy, metadata description, and this table together.
