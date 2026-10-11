# LocAI Studio v6.4.2 changelog

## Provider execution

- Added DeepSeek, Z.ai/GLM and Alibaba/Qwen provider-native Chat/Code/creative surfaces from the
  completed Phase-5 implementation.
- Completed their Project responders and Roundtable/Hub execution routes with exact provider keys,
  bases, model rosters, spend and provenance.
- Removed the shared-runner fallthrough that could send an unknown/new speaker through Kimi/xAI.
- Applied Qwen's function-tool guard on the actual Chat/Code production path.
- Corrected compatible URL joining for Z.ai `/api/paas/v4/chat/completions` and Alibaba's single
  `/compatible-mode/v1/chat/completions` suffix.

## Models, evidence and recommendations

- Added Models & Roles to Hub Account with capability-state and eligibility authority preserved.
- Added private Prefer/Disable/note controls and editable exact-model Role presets.
- Added Lessons Learned over the existing two-layer telemetry and `aggregateLessons`.
- Added deterministic recommendation engine v1 with hard exclusions, inspectable scoring,
  recommendation provenance and explicit user override tracking.

## Navigation and integration

- Roundtable availability and Hub speaker catalogs now consume central connection/roster truth.
- Generate/Interact destination switching uses `providerSurfacesFor`; Welcome and Project origin
  navigation include the new provider spaces.
- Existing provider-native creative pages and accepted UI structure remain intact.

## Spend and truth

- DeepSeek's supplied first-party time-tiered pricing is retained.
- Unresolved GLM-Image, CogVideoX, Qwen Image and Wan rates remain Unknown.
- D13 Qwen Web Search remains closed as Unknown and cannot satisfy hard requirements.

## Validation policy

All builder validation is deterministic and `$0`; no paid or browser smoke was performed. See
`V6_4_2_TEST_RESULTS.txt` and `V6_4_2_KNOWN_LIMITATIONS.md`.
