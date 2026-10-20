# v6.8.5.2 Gate A — focused compatibility and controls matrix

Status: **ENGINEERING PREFLIGHT** for the authorized v6.8.5.2 build (owner authorization, 2026-10-20). It is not a release
certificate. Source read at the exact qualified baseline `369e2685ccb26a1496aad0306d8410f8ff8d94cd` (v6.8.5.1), on the
designated build branch `claude/inspiring-shannon-zuwzac`. Planning record: issue #69 and its six comments, including the
2026-10-20 audit reconciliation (Grok is pinned in the WebSocket URL).

Network note: this cloud container's egress policy refuses `docs.x.ai` and `ai.google.dev` (proxy `connect_rejected`).
Provider facts below come from the source as delivered, the owner's #69 research (official pages, 2026-10-19), and
search-indexed copies of the official reference pages. Nothing below was confirmed with a paid provider call, and none
was made.

## 1. Established facts, re-verified at the baseline

| # | Fact | Source (baseline) | Verdict |
| --- | --- | --- | --- |
| F1 | `look.ts` already recognizes natural camera/screen requests ("what am I holding", "look at me", "what's wrong with my screen", "look at … screen/window/display"). | `src/utils/tai/senses/look.ts` `lookRequest` | Confirmed. The owner's "TAI, visual analysis" alias and the clarifying "Screen or camera?" turn do **not** exist yet; Gate B extends this one function. |
| F2 | One-frame local Qwen vision, exact-preview SHA-256 binding, single use, Vision Evidence. | `look.ts` (`confirmLook`, `takeLook`), `qwenResponder.ts` (generate `image:{ref,sha256}`), `scripts/locai-qwen-service.mjs` slot, `tests/live-session/tai-qwen-vision.ts` (11/11 PASS here, fixture runtime) | Confirmed (fixture). Owner-Mac PASS recorded in #59/#69. |
| F3 | Apple: `LanguageModelSession(instructions:)` with default guardrails; `GenerationOptions(temperature:maximumResponseTokens:)` supported by the native module. | `scripts/tai-native/Senses/AppleModelModule.swift` `appleMakeSession`, `appleOptions`, `respond` reads `temperature`/`maxTokens` | Confirmed. `appleBrain.ts` currently sends **neither** on `respond` (Apple defaults). |
| F4 | Qwen: mlx-vlm 0.7.8, temperature 0.6, top-P 0.95, output default 512 / max 768, thinking disabled (template **and** stream), prefill 512, context 16,384. | `scripts/locai-qwen-worker.py` `MAX_OUTPUT_TOKENS`, `validate_request`, `prompt()`, `generate()`; `qwenResponder.ts` identity check | Confirmed. Sampling is hard-coded in the worker; the launcher forwards text bodies unchanged and rebuilds image bodies (`maxTokens` only). |
| F5 | Grok's model is pinned in the WebSocket URL, not in `session.update`. | `xaiRealtimeProtocol.ts` `XAI_VOICE_MODEL = 'grok-voice-think-fast-2.0'`; `xaiRealtimeAdapter.ts` `socket(\`${XAI_REALTIME_URL}?model=…\`)`; requested/resolved receipt from `session.updated` | Confirmed. **No missing-pin blocker.** |
| F6 | Current Grok pin `grok-voice-think-fast-2.0`. | same | Confirmed. Contemporary listings show `grok-voice-latest`, `grok-voice-think-fast-2.0`, `grok-voice-think-fast-1.0`; xAI recommends `-latest` for direct sessions. The pin is **unchanged** (a model migration is a separately approved change; see §4). |
| F7 | Standard `gemini-3.8-live` has no configurable `thinkingLevel`. | `scripts/gemini-live-wire.mjs` `geminiLiveSetup` (no thinking config); #69 official research | Confirmed. No thinking control is offered for Gemini Live. |
| F8 | The single WebGL Surface Field already performs analytic domain warping. | `src/surface/field.glsl.ts` `warpAndPulse` (pointer swirl, ambient drift, impulse rings before `hexEdge`); `renderer.webgl.ts` one program/one draw; `tier.ts` p95 watchdog, `gpu-busy`, reduced motion | Confirmed. Gate E adds one bounded term to `warpAndPulse`; no new context, pass or canvas. |
| F9 | Local natural barge-in hard-stops speech and cancels the reply. | `Voice/BargeIn.swift` `maybeBargeIn` → `stopSpeech`; `appleSpeechAdapter.ts` `bargeIn` → `user.speech-started`; `sessionController.ts` `interrupt('user-speech')` | Confirmed. Gate D changes only the local voice path; Grok/Gemini keep provider turn semantics. |
| F10 | Transcript store limits: 10/20/50 sessions, 0/7/30/90 days, 8 MiB per record, 32 MiB aggregate, strict IndexedDB KV accepting `Blob`. | `src/utils/tai/transcriptStore.ts`; `src/utils/idb.ts` `IdbValue = string | Blob`, `idbAtomicUpdate` | Confirmed. Gate B budgets images separately (no image bytes in transcript JSON). |
| F11 | Owner image acceptance 32 MiB (`TAI_IMAGE_MAX_BYTES`) vs Qwen worker transport 6 MiB (`IMAGE_MAX_BYTES`). | `src/utils/tai/localImage.ts`; `scripts/locai-qwen-worker.py` | Confirmed separate contracts. Retention never changes either. |

## 2. Controls matrix (what v6.8.5.2 exposes)

States: **WIRED** = implemented end to end and offered; **FIXED** = a real setting shown read-only (not adjustable here);
**UNWIRED** = documented upstream but not wired or authorized here (shown as such, no switch); **UNSUPPORTED** = not offered by
this model/transport; **SDK-DEPENDENT** = offered only when the installed native build reports it.

### Apple Intelligence (on-device; also the Apple half of Qwen + Apple)

| Control | State | Bounds / default | Binding | Basis |
| --- | --- | --- | --- | --- |
| Temperature | WIRED | 0.0–1.0, step 0.05; default *Apple default* (omitted) | next turn | `GenerationOptions.temperature` already read by `respond` |
| Maximum response tokens | WIRED | 64–1,024; default *Apple default* (omitted) | next turn | `GenerationOptions.maximumResponseTokens` already read by `respond`; the on-device context is small, so the ceiling stays well under it |
| Guardrails: Default / Permissive content transformations | SDK-DEPENDENT | default *Default* | **new session** (the model object is chosen when the session is created) | `SystemLanguageModel(guardrails: .permissiveContentTransformations)`; the native module reports `guardrailModes` in its manifest only from a build that compiled the call. Applies to free-text string generation only; typed decisions (`decide`) always use Default. Not an unrestricted mode, and not a LocAI permission. |
| Sampling mode (greedy / top-k / nucleus) | UNWIRED | — | — | `GenerationOptions(sampling:)` exists in the SDK; not owner-Mac tested, so not offered |
| Tools / tool calling | UNSUPPORTED here | — | — | TAI's Apple path uses no model tools (app-directed only) |

### Qwen3.5-4B (MLX-VLM 0.7.8)

| Control | State | Bounds / default | Binding | Basis |
| --- | --- | --- | --- | --- |
| Temperature | WIRED | 0.0–1.2, step 0.05; default **0.6** | next turn | worker `stream(... temperature=)` |
| Top-P | WIRED | 0.50–1.00, step 0.01; default **0.95** | next turn | worker `stream(... top_p=)` |
| Maximum output tokens | WIRED | 64–768; default **512** | next turn | existing `maxTokens`, worker ceiling 768 unchanged |
| Thinking | FIXED off | — | — | Disabled in template and stream; no separate thinking budget is demonstrated within the 768 ceiling |
| Context window, prefill, KV size, image processing limits | FIXED | 16,384 / 512 / 16,384 / ≈980 image tokens | — | Not casual sliders (owner decision) |
| Top-K, min-P, repetition penalty | UNWIRED | — | — | Not verified against the pinned mlx-vlm 0.7.8 stream signature |
| Profanity / moderation toggle | UNSUPPORTED | — | — | The worker has no moderation layer; behavior comes from the persona and the model |

### Qwen + Apple (hybrid route, not a third model)

Route card. Uses the Qwen and Apple settings above for whichever model answers a turn; the route receipt records which one.

### Grok Realtime (xAI; paid; `grok-voice-think-fast-2.0` pinned in the URL)

| Control | State | Notes |
| --- | --- | --- |
| Voice | WIRED (existing) | `XAI_REALTIME_VOICES`; session-bound |
| Turn detection | FIXED `server_vad` | Manual turn detection would need client commit/response events this adapter does not send. VAD tunables (threshold, silence, prefix padding) are documented only by third parties for this endpoint here: UNWIRED. |
| Input transcription | FIXED on (`grok-transcribe`) | Required for TAI's transcript |
| Reasoning effort `high` / `none` | UNWIRED | Documented on the official Voice reference (default `high`), but its exact `session.update` placement for the pinned model could not be confirmed from the official text reachable here, and confirming it needs a paid canary. Not offered as a switch. |
| Requested / resolved model | WIRED (existing receipt) | `session.updated.session.model` |
| Tools, search, MCP, vision | UNSUPPORTED (deliberately off) | `tools: []`; controller refuses non-empty tool consent |

### Gemini Live — Free profile and Paid profile (`gemini-3.8-live`)

| Control | State | Bounds / default | Binding | Basis |
| --- | --- | --- | --- | --- |
| Voice | WIRED (existing) | `GEMINI_LIVE_VOICES` | new session | |
| Start-of-speech sensitivity | WIRED | *Provider default* · High · Low | new session; part of the approved setup the broker locks into the ephemeral token | `realtimeInputConfig.automaticActivityDetection.startOfSpeechSensitivity` (official Live reference) |
| End-of-speech sensitivity | WIRED | *Provider default* · High · Low | new session | `…endOfSpeechSensitivity` |
| Silence duration | WIRED | *Provider default* or 100–2,000 ms | new session | `…silenceDurationMs` |
| Prefix padding | WIRED | *Provider default* or 0–1,000 ms | new session | `…prefixPaddingMs` |
| Input/output transcription | FIXED on | | | Required for TAI's transcript |
| Thinking level | UNSUPPORTED | | | Standard Live has none; the extended-thinking model is not wired |
| Tools, search, function calls, image/video input | UNSUPPORTED (deliberately off) | | | Unexpected `toolCall` already fails closed |

Free and Paid remain separately governed credential/economic profiles; neither proves entitlement or a zero-cost invoice.

## 3. Configuration contract (Gate C)

One versioned record (`locai.tai.modelConfig/1`) in the existing `localStorage` preferences pattern, one section per card,
validated against the matrix above on read and write (out-of-range or unknown values are refused, not clamped silently).
Effective values are hashed (`configHash`) and recorded on each turn (local) or at session start (Grok/Gemini). Turn-bound
local settings take effect at the next owner turn; session-bound settings (Apple guardrails, all Grok/Gemini settings)
show as **pending** while a session is live and apply only when the owner starts a new session.

## 4. Decisions needing no owner input, and one recorded for the owner

- No new resident model, dependency, macOS requirement or tool framework.
- No change to the Grok pin. **For the owner:** `grok-voice-latest` is now the provider's recommended alias. Migrating, and
  wiring `reasoning.effort`, would each need a separately approved, bounded paid canary to confirm the wire contract. Both
  are recorded as UNWIRED, not blocked.
- The extended-thinking Gemini model is not introduced.

## 5. Gate A acceptance

Matrix source-backed; no new platform architecture; no missing-model-pin false blocker. Proceed to Gate B.
