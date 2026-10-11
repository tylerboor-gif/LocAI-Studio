# v6.4.5 Known Limitations

- Wan 3.0 and CogVideoX-3 remain live-canary Unknown. Their request/archive
  paths were not paid-smoked in this build.
- GLM-Image, CogVideoX, Qwen Image and Wan creative rates remain Unknown where
  first-party rates are unavailable; the UI and ledger do not call them free.
- Hosted Z.ai image editing is not exposed because the integrated endpoint has
  no verified source-image edit contract.
- Qwen Edit Sessions remain deferred: the current session shell directly owns
  xAI models, limits, pricing and submitters and cannot be safely adapted by a
  narrow provider hook in this release.
- Old archive entries without `originSurface` or `providerRecipe` use the
  documented provider/mode and legacy fallbacks and can restore only metadata
  they originally stored.
