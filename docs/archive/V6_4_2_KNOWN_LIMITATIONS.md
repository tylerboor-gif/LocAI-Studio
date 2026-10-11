# v6.4.2 — Known limitations

## Qwen3.8-Flash hosted Web Search is unresolved

This is the closed D13 decision. First-party readings in the supplied research pack conflict, so
`QWEN3_8_FLASH.tools.hostedWebSearch` remains `unknown`. Unknown fails hard eligibility,
`TOOL_CAPABILITIES.alibaba` exposes no Web Search switch, and the UI says **Not yet verified** rather
than unsupported. The roster and recommendation engine do not treat this capability as available.

## Four creative prices remain Unknown

The supplied first-party pack does not resolve GLM-Image per-image, CogVideoX video, Qwen Image
`qima_*` pixel-tier USD, or Wan 3.0 per-second rates. Their metering basis and observed counts are
recorded, but settlement remains `spendClassification: 'unknown'`—never `$0`. DeepSeek's supplied
first-party peak/off-peak token rates are implemented and are not part of this limitation.

## Wan 3.0 is preview

Alibaba marks `wan3.0-video-prime` and `wan3.0-video` as preview. The lifecycle is visible on the
profile and video page; its contract may change.

## New-provider live behavior remains owner-tested

No paid call or browser smoke ran in this build. DeepSeek is intentionally one-shot until its event
sequence is verified. Z.ai's OpenAI-compatible Chat/Code route now uses its native
`/api/paas/v4/chat/completions` path, but exact live streaming/tool behavior still needs owner smoke.
Alibaba's workspace-scoped API host cannot use a static Vite proxy and may require a parameterized
proxy if browser CORS blocks it.

## Provider asset host allowlists are unconfirmed live

Z.ai and Alibaba outputs are fetched through this app's origin and immediately archived because
provider URLs expire. The allowlisted result hosts were derived from supplied provider documentation,
not a live generation. An unexpected host is reported as needing an explicit proxy entry; LocAI does
not become an open URL fetcher.

## Region coverage differs across Alibaba services

The provider's text, image and video offerings do not share one regional matrix. Connection config
stores the declared region/workspace, while `ALIBABA_MODEL_REGIONS` gates each model separately. A
region valid for one service may be invalid for another; legacy `International`/`China` values remain
visible and incomplete until the user chooses a real region.
