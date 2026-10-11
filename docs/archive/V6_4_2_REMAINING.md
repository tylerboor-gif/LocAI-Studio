# v6.4.2 — completion state

The supplied `LocAI-studio_v6_4_2_phase5.zip` is the authoritative baseline. Phases 1–5,
their discrepancy classifications, deterministic suites and accepted limitations were preserved.

## Completed after Phase 5

- DeepSeek, Z.ai/GLM and Alibaba/Qwen now execute through Projects, Roundtable and Hub using their
  own credentials, endpoint, model roster, spend and provenance paths. The former generic Kimi/xAI
  fallthrough is gone and compact production-path fixtures cover all three routes.
- Qwen Chat/Code applies the same malformed-function guard as its pure request builder. Compatible
  endpoint joining now produces exactly one `/v1` for Alibaba and Z.ai's native `/api/paas/v4/chat/completions`.
- Roundtable availability and Hub speakers derive from central connection, roster and speaker truth.
- Models & Roles shows connection status, lifecycle, modalities, tool truth through
  `capabilityState`, availability through `resolveRoster`, published facts, external evidence,
  LocAI-observed evidence and private user preferences without merging those evidence classes.
- Lessons Learned renders `aggregateLessons` by model/provider/role/task/project and always shows
  call/task sample counts, outcomes, retries, fallbacks, verification, repairs, acceptance, spend and
  unpriced calls.
- Recommendation engine v1 is deterministic: hard requirements exclude first, explicit evidence
  explains ordering, recommendations never execute work, and user choices persist as overrides.
- Global Generate/Interact switching, Welcome doors and Project origin groups include the new
  providers through central route/connection truth.
- The supplied first-party pack resolves DeepSeek's time-tiered rates. It does not resolve the four
  creative prices listed below, so they remain `Unknown` rather than guessed or shown as `$0`.

## Accepted limitations / owner smoke

- GLM-Image per-image, CogVideoX video, Qwen Image `qima_*` pixel tiers and Wan 3.0 per-second prices
  remain unresolved.
- Qwen Web Search D13 remains a closed `unknown` capability and fails hard requirements.
- Alibaba's workspace-scoped API CORS behavior and derived CDN host allowlist need live owner smoke.
- DeepSeek is intentionally one-shot until its streaming event contract is verified.
- No paid provider call or browser smoke was performed by the build session.

## Release gates

See `V6_4_2_TEST_RESULTS.txt`. Broad lint backlog is not a release gate.

## NEXT ACTION

Owner browser and live-provider smoke from the packaged v6.4.2 build.
