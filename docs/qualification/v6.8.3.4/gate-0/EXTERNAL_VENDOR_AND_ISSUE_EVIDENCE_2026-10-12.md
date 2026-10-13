# v6.8.3.4 Gate 0 — externally reviewed vendor contracts and GitHub issue references

**Source-review date: 2026-10-12 (US Eastern). Document-only evidence packet.**  
**Prepared by:** LocAI planning/review assistant, through public original vendor documentation and connected *private* GitHub issue reads.  
**Why:** Cloud-Sol's cloud proxy returned HTTP CONNECT 403 for official vendor sites and GitHub GraphQL/REST, although authenticated Git operations worked. This source-linked packet supplies an independent, dated contract review that can be fetched as plain Git content, **not a claim that Sol's own proxy can reach these domains**. It neither changes any production code nor authorizes provider spending, self-update of prices, or official release.

**IMPORTANT provenance distinction:** The claims below were manually re-reviewed on original vendor URLs from a separate accessible client during this planning turn. They are not live API tests, entitlements, vendor account access, proof of latest pricing at any later implementation date, or a substitution for final exact-model serialized-wire and receipt tests. The owner may authorize using this dated packet as an approved source input when direct read access remains unavailable; if sources materially change or a required fact is missing, STOP/ask. Do not quietly waive the universal intake contract [#45](https://github.com/tylerboor-gif/LocAI-Studio/issues/45).

## 1. Claude Haiku 5.5 — official source review

Primary official source: https://platform.claude.com/docs/en/models/haiku-5-5/overview  
Official behavioral/migration source: https://platform.claude.com/docs/en/models/haiku-5-5/whats-new-haiku-5-5  
Official pricing detail: https://platform.claude.com/docs/en/about-claude/pricing  
Migration guide: https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide

**Published exact contract on review date:**
- Claude API model ID `claude-haiku-5-5`. Input text and images; output text. Context window 1,000,000 tokens; standard maximum output 128,000 tokens; separate beta *Batch* maximum 300,000 output tokens with explicit beta header, **not** regular Messages capability.
- Adaptive thinking defaults on; effort default `medium`. Manual extended thinking `budget_tokens` is not the supported Haiku 5.5 path. `temperature`, `top_p`, and `top_k` should be **omitted**; the model may reject them with HTTP 400. A final assistant-prefill message is also not supported.
- Its newer tokenizer can count roughly **30% more** tokens than Haiku 4.5 for the same text, with content-dependent variance. Thinking blocks can be present before text blocks and older thinking blocks may remain in context; use typed content parsing and accurate usage rather than assuming the first block is text.
- Standard USD **per million tokens** for prompt lengths at or below 100,000 input tokens: input **$0.10**, output **$0.50**. For prompts above 100,000 tokens: input **$0.50**, output **$2.50**. The applicable tier is determined per request, including cache read/write tokens in prompt length, and the higher tier applies to the **whole request** once threshold crossed.
- 5-minute prompt-cache write: **$0.125 / $0.625** per MTok, low/high tier. 1-hour cache write: **$0.20 / $1.00**. Cache read: **$0.01 / $0.05**. Published Batch input/output discount **50%**; Batch eligibility through LocAI's **actual** transport/permission/receipt pathway is a separate qualification.
- Tools and additional features: never extrapolate from model family or availability of an Anthropic API feature. Qualify specific model, API, registered tools, and exact UI transport compatibility. Account live entitlement remains **unverified**.
- Source shows model released October 7, 2026, active as of review.

**Required integration checks:** model catalog/alias/eligibility on every genuine Anthropic text/vision surface; thinking/effort/sampling validation; request serialization; 100,000/100,001 tier boundary; cache/Batch pricing & authorization only if supported; typed thinking blocks; provider pricing Account displays, quote, request receipt and Global Ledger. Keep existing defaults. No paid requests.

## 2. Grok Imagine Video 1.5 Lite — official source review

Primary official model source: https://docs.x.ai/developers/models/grok-imagine-video-1.5-lite  
Official feature matrix (last updated October 8, 2026 when reviewed): https://docs.x.ai/developers/model-capabilities/video/overview  
Official video API implementation: https://docs.x.ai/developers/model-capabilities/video/generation

**Published exact contract on review date:**
- Exact model ID `grok-imagine-video-1.5-lite`. Only the basic **text-to-video** and **image-to-video** modes are to be implemented for LocAI v6.8.3.4, reusing its existing async submit → `request_id` → poll → download adapter.
- Duration **1–15 seconds**; resolutions 480p, 720p and 1080p; **1080p is upscaled from 720p**. Generated native audio with lip-synced speech. For image-to-video, output aspect matches source image, so a provided `aspect_ratio` is ignored in that mode.
- Official matrix: Lite does **NOT** support multi-reference-image video, reference voices, first/last frame controls, keyframes, video editing or video extension. Do not leak these fields to Lite's outgoing request or show it as eligible in advanced Video Composer/Editor/Reference/Extend.
- Published USD video output cost **per generated second**: 480p **$0.02**, 720p **$0.03**, 1080p **$0.14**. Published input image charge **$0.01 per image** where applicable. Costs/terms can vary by region/other input class; preserve accurate applicable rate, sources and unknowns. Model listing references `us-east-1`, `us-west-2`. Do not infer undisclosed taxes, invoice totals, free usage or Batch discounts.
- Provider account availability and successful live generation remain **unverified**. An async 200/request ID or fixture receipt does not prove final vendor billing or output compatibility.

**Required integration checks:** canonical model ID, capability negatives, only xAI *basic* T2V/I2V selectors, no inherited full-1.5 params, 480p/720p/1080p × 1–15s preflight, I2V input image surcharge, estimated vs settled vs unknown receipts, provider pricing/account display, spend authority and Global Ledger; no paid generation without separate owner approval.

## 3. Owner-specified Github issue/acceptance context, verified via connected private repo

**Repository:** `tylerboor-gif/LocAI-Studio` (private). Connected GitHub issue reads were successful in the planning environment on 2026-10-12, while the builder's GitHub REST/GraphQL proxy returned Forbidden.

- [#39](https://github.com/tylerboor-gif/LocAI-Studio/issues/39): Fast-track Haiku 5.5 and Imagine Lite on **existing** transports; official model ID, exact capability limits, full pricing/receipt truth; no automatic paid calls. **Owner clarification:** Lite goes only in existing **basic xAI T2V/I2V** tabs, not advanced video modes.
- [#45](https://github.com/tylerboor-gif/LocAI-Studio/issues/45): **Permanent model intake invariant** across exact identity, authorized surfaces/tools/capabilities, controls/serialized wire, pricing pages/quotes/budgets, receipts/histories and canonical Ledger. Unknown does not mean $0. An option merely appearing in a selector is **not** integrated.
- [#44](https://github.com/tylerboor-gif/LocAI-Studio/issues/44): Owner-editable Test Lab-only Voice & Behavior prompt **inside existing Voice & Session right rail**, effective on *next owner-authorized session*, with zero reconnect/provider charge on editing or saving; existing mandatory instructions retain authority. Future local responder later.
- [#30](https://github.com/tylerboor-gif/LocAI-Studio/issues/30), [#31](https://github.com/tylerboor-gif/LocAI-Studio/issues/31): Genuine microphone capture red neural tint; separate actual playback, processing, interruption, reduced-motion/a11y. No fake mic based on permission or provider connection.
- [#19](https://github.com/tylerboor-gif/LocAI-Studio/issues/19): v6.8.3.3 Gallery-card *preview* owner accepted with notes. v6.8.3.4 **production** promotion must preserve actual card media, prompt/settings/notes/footer, neutral radial center, existing source handlers, independent Favorites vs collections with post-generation assignment, functioning inline prompt/date pencil, meaningful arrow or removal, unsent model-qualified vision-image drafts. No automatic API send.
- [#4](https://github.com/tylerboor-gif/LocAI-Studio/issues/4), [#35](https://github.com/tylerboor-gif/LocAI-Studio/issues/35): Verify actual remaining Hub overlapping-inspector/pinned rail collisions **after v6.8.3.3's prior fix**; only correct reproduced problems. Where touched, consistent accessible temporary-card red upper-left close affordance; no broad Hub rewrite.
- [#1](https://github.com/tylerboor-gif/LocAI-Studio/issues/1): Future order: complete v6.8.3.4; TAI image-drop [#33](https://github.com/tylerboor-gif/LocAI-Studio/issues/33) and owner-approved mockup-first event horizon [#43](https://github.com/tylerboor-gif/LocAI-Studio/issues/43) in **additional pre-v6.8.4 work**; v6.8.4 reserved for new local eligible text-model Governor audition and genuine call-and-response TAI.

The complete owner-reviewed implementation contract in this private repository remains:
`docs/build-contract/LocAI_v6.8.3.4_CAPABILITY_TAI_RADIAL_HUB_BUILD_PLAN_2026-10-12.md`.

## 4. Builder use, limitations and STOP gates

1. **Do not treat this file as an unblock for GitHub API permissions.** If the builder needs direct PR/issue management, report its exact restriction; authenticated Git fetch/push already succeeded, and Github PRs #34/#40/#42 were independently reported merged/closed from the planning account on October 12. Issue links + source review here support context; future issue changes must be rechecked where possible.
2. **Do not treat this packet as fabricated first-party access from the builder.** The exact official URLs are above. If cloud access can be safely fixed through user-controlled environment allowlists (`platform.claude.com`, `docs.x.ai`, `api.github.com`), prefer direct reads with existing authentication. Do not try to evade the network proxy or alter credentials/disable TLS.
3. When access still cannot be restored, the owner may **explicitly authorize** use of this independently source-reviewed, dated packet as the implementation-time official-doc review input for a bounded v6.8.3.4 development candidate. It is not permission to enable uncertain features or broaden model support. Unknown exact API schema/entitlement remains BLOCKED until proven by safe source contract or separately approved live call.
4. During implementation, link exact official source for every registered pricing/capability record and implement positive/negative test assertions. Full end-to-end provider-live success remains owner-paid PENDING; all locally generated results are deterministic/wire emulation unless actually called.
5. **Branch safety:** This evidence file is on a documentation-only branch created from the current v6.8.3.4 Gate 0 branch, with **no product or version change**. To use, cherry-pick *only the evidence-file commit* or read/copy its contents into the actual v6.8.3.4 branch; don't merge unrelated branch ancestry. Source baseline stays unchanged until the implementing builder resumes.
