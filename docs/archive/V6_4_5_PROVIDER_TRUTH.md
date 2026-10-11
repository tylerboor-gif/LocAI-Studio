# v6.4.5 Provider Truth

## Certified baseline

- Z.ai GLM Image generation/archive/Gallery: owner-smoke PASS in v6.4.4.1.
- Alibaba Qwen Image synchronous multimodal generation/archive/Gallery:
  owner-smoke PASS in v6.4.4.1.

v6.4.5 preserves those request/retrieval/archive spines. Qwen's verified sync
request now serializes `n` 1–6 and accepts no more than three ordered references.
Missing creative prices remain Unknown, never `$0`.

## Current boundaries

- DeepSeek Chat/Code/Projects use Responses `reasoning: { effort }`: none, low,
  high or max. High is the default; temperature is omitted while active.
- Hosted Z.ai GLM Image remains text-to-image only. I2I is explicitly deferred.
- Wan supports provider-native text, frame-conditioned and reference-media
  recipes. CogVideoX retains text, image and first+last-frame modes.
- Wan and CogVideoX have deterministic coverage but no live owner certification
  in this release. No provider call was made during the build.
