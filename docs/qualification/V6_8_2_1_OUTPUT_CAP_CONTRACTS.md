# v6.8.2.1 — Output-cap field and reasoning-token semantics, per provider

Checked 2026-10-08 (builder research, no provider calls). Authority in code: `src/utils/modelContract.ts`
(`outputCapFor` = field name; `reasoningWithinCap` = whether the cap also bounds reasoning tokens).

| Provider | Field LocAI transmits (Roundtable/Chat) | Reasoning inside the cap? | Status | Source |
|---|---|---|---|---|
| OpenAI (Chat Completions / Responses) | `max_completion_tokens` / `max_output_tokens` | Yes — "upper bound … including visible output tokens and reasoning tokens" | **documented** | OpenAI API reference (CompletionCreateParams `max_completion_tokens`, as mirrored in the official SDK schema) |
| Anthropic Messages | `max_tokens` (required) | Yes — `thinking.budget_tokens` must be below `max_tokens` | **documented** | Anthropic extended-thinking docs |
| Moonshot / Kimi | `max_tokens` (v6.8.2.1 fix: was `max_completion_tokens`) | Yes — reasoning_content + content ≤ `max_tokens` | **documented** | platform.moonshot.ai / platform.kimi.ai "Using thinking models" guide |
| Google Gemini (Interactions) | `generation_config.max_output_tokens` | Third-party reports say thinking draws from the same allowance; first-party wording not confirmed by the builder | **unverified** | — (owner/first-party verification pending) |
| xAI | `max_tokens` | not verified | **unverified** | — |
| Z.ai GLM | `max_tokens` (v6.8.2.1 fix) | not verified | **unverified** | — |
| DeepSeek | `max_output_tokens` (Responses) | not verified | **unverified** | — |
| Alibaba DashScope | `max_tokens` (v6.8.2.1 fix) | not verified | **unverified** | — |

## Consequence in code (no guessing)

* **Admission** (every provider): the broker reserves the bound of the *transmitted* body — UTF-8 bytes of the whole
  serialized request (≤ 1 token/byte) + overhead, and the transmitted cap — at the canonical rate. Verified equal to a
  recomputation from the sent body for GPT, Grok, Kimi, GLM, Claude, Gemini and DeepSeek.
* **Unreported usage after dispatch**: only on a **documented** wire is the exposure classified `bounded` (held against
  headroom, does not block unrelated seats). On an **unverified** wire it stays **Unknown**, exactly as v6.8.2 did, and a
  strict ceiling refuses further spend with an explicit reason until the owner allows Unknown spend.
* Residual risk: an HTTP failure from an *unverified* provider seat can still stop later seats under a strict ceiling
  (honestly, with the reason). Verifying those four contracts first-party converts them to `documented`.
