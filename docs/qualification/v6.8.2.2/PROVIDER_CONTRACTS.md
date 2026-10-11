# Targeted provider contract checks — 2026-10-09, no paid calls

| Wire | Documentation result | LocAI treatment |
|---|---|---|
| Kimi Chat Completions | `max_tokens` is a deprecated alias; current completion cap is `max_completion_tokens`. Thinking guide bounds reasoning plus visible content. Full cache breakdown arrives in final streaming usage; interrupted streams may omit it. | Cp4 field correction preserved. Per-choice usage fallback is incomplete cache evidence when breakdown is absent; preserve uncertainty. |
| Gemini 3 / 2.5 Interactions | Google explicitly documents a combined thought/output infrastructure cutoff using `generation_config.max_output_tokens`. | Documented only for those models on `/interactions`, including streamed query suffix. No generic compatible transport upgrade. |
| DeepSeek flash / v4-pro Responses | First-party response reference explicitly includes visible and reasoning tokens in `max_output_tokens`. | Documented for those exact IDs on `/responses`. |
| Z.ai GLM | Current parameter docs describe maximum generated tokens but the reviewed material does not establish a combined reasoning cap on the direct GLM wire. | Capability limitation in Hard Stop; available in Advisory. |
| xAI Grok | Docs map cap fields and separately describe reasoning usage; reviewed direct-wire material does not establish the combined cap contract. | Capability limitation in Hard Stop; available in Advisory. |
| Alibaba Qwen | Current Chat reference distinguishes answer-only `max_tokens` from combined `max_completion_tokens`, with model-specific exceptions. LocAI's current Qwen Chat wire sends `max_tokens`. | Capability limitation on that wire. No unrelated adapter conversion or claim of incompatibility. |

Sources consulted directly:
- https://platform.kimi.ai/docs/api/chat.md (downloaded and inspected schema/cache/stream sections)
- https://platform.kimi.ai/docs/guide/use-thinking-models.md
- https://platform.kimi.ai/docs/pricing/websearch.md (canonical three services retained)
- https://ai.google.dev/gemini-api/docs/thinking (Interactions token-limit section and supported model table)
- https://api-docs.deepseek.com/api/create-response/ (`max_output_tokens`, exact model IDs)
- https://docs.z.ai/guides/overview/concept-param
- https://docs.x.ai/developers/model-capabilities/text/comparison
- https://docs.x.ai/developers/tools/tool-usage-details
- https://www.alibabacloud.com/help/en/model-studio/qwen-api-via-openai-chat-completions

Documentation status is distinct from empirical provider qualification. No live calls establish these build's transport compatibility. Existing historical v6.8.2.1 cap document stays unchanged as prior evidence; this document records the delta.
