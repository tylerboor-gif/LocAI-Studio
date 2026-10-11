# LocAI v6.7.0 — Gemini Interactions transport, Gemini 3.8 / Omni GA / Sonnet 5.5, a truthful model lifecycle, and Self-Build verification truth

Finalization 2026-09-30. Frozen contract: supplied original 2026-09-29 primary plan → ERRATA 1 → ERRATA 2 → `build-contract/LocAI_v6_7_0_FINALIZATION_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-09-30.md`. Starting tree: verified supplied NOT_PROMOTED checkpoint, 1132 normalized files / `a8bc414bb0666782a140ed1baaa36951f67548ea0b2ecb96028fecd67d130ffd`.
Built by the cloud engineer, not a Self-Build run. Current release evidence is the generated promoted qualification manifest. The gated packager refuses any tree/archive fingerprint mismatch.

## Finalization / corrective closure
Finalization closure (2026-09-30, version unchanged at 6.7.0): canonical lifecycle Sweep; raw-only catalog IDs stay unqualified and out of production selectors; current Gemini Chat/Generate eligibility and retirement records; exact-only live pricing with requested/served alias settlement; Hub task IDs and full local history replay signed envelopes after truncation; generic video/PDF uses the shared file-routing service; Gemini rail uses current controls, shared system presets/saved prompts, and display-only output limits; New Models guidance wraps; Omni explains local authority, temporary egress and usage pricing; Published Pricing shows current exact image/Omni/Veo rows. No paid calls or browser smokes. Owner smokes remain pending; Self-Build remains UNEARNED/DEFERRED.
## A — Transport authority (one place decides the Gemini wire)
- `utils/geminiTransport.ts`: pure resolver. Interactions is the modern default; `generateContent` stays behind it for dynamic `*-latest` aliases and capabilities Interactions lacks (explicit-cache, batch, video_metadata, custom safety), each with a stated reason; Veo keeps its long-running family; Live is refused.
- Core GA Interactions (text, image/audio/document input, system instruction, function calling, structured output, thinking, Google Search, Code Execution, URL Context, File Search invocation) → **`v1`**. Image generation, Image Search, Omni and video input → `v1beta` with the reason “no affirmative stable-v1 schema proof”. File Search store management is pinned to `v1beta` separately. The version is data (`GEMINI_V1_CORE`) and appears on every receipt.
- `store:false` everywhere by default; provider-stateful continuation is an explicit opt-in (Omni “Edit this result”).
- Every trace row carries a transport receipt (family · version · state · streaming) and, for a fallback, `requestedModel` → the model that answered. Pricing settles against the model actually called.

## B — Interactions engine (`utils/geminiInteractionsEngine.ts`, `geminiTurn.ts`)
- Typed step parser, SSE assembler (all four server-side tools: Search, Code, URL Context, File Search), function loop with `call_id` (legacy lane uses `id`), exact dated settlement, Stop-safe streaming, per-model fallback routing.
- **Continuation envelope:** with `store:false` the signed provider steps are kept locally and replayed exactly, tied to stable local conversation + turn identity, with a chain digest: a semantic edit invalidates that turn and everything downstream; real prompt trimming starts a fresh chain and says so on the trace. (Interact, Projects, Roundtable and resumable Hub workers carry stable IDs; independent Compare, Quick Ask and Hub planning/review calls are one-shot.)
- Provider discrepancies (a server-tool result missing documented fields) are recorded, never hidden; replay policy is per tool.
- ⚠️ Streamed citations use an **assumed** `text_annotation` delta shape (unverified). If sources do not arrive the row says “sources not returned” — never a fake grounding result. OWNER_SMOKE D settles it.

## C — Gemini models, controls and pricing
- `modelCapabilities.resolveGeminiGeneration` is the single gate on both wires: Google’s official per-model thinking matrix (12 models, exact ids), `minimal` as a real rung, no sampling parameters for 3.6+ or aliases. Unknown models and aliases get **no** control.
- Pinned `gemini-3.8-flash` is the normal default; `*-latest` are labelled dynamic aliases (unknown contract, unknown price). Quick Ask’s cheap lane is its own explicit decision: pinned `gemini-3.5-flash-lite`.
- Curated Gemini profiles (`data/geminiProfiles.ts`) drive modalities/limits and the audio-worker list; their price is read through the exact resolver.
- One settlement (`geminiSettlement.ts`) prices the trace row and the visible spend; the legacy family-rate fallbacks are gone. Search is quota-dependent (5,000 free/month across Gemini 3.x, then $14/1,000) and is reported that way.

## D — Search UX preserved
The Quick Ask grounded-search popover (layout, “GROUNDED — N SOURCES” label, source links, free-vs-paid disclosure) is unchanged. Google’s required `search_suggestions` render in the same sandboxed iframe as the Image page, and in the Interact tool row. A mounted regression test protects it.

## E — Creative
Plain image generation (`geminiImage`, shared with Compare) now goes through the resolver-routed Interactions helper. Per-model Thinking control appears only where Google publishes a ladder (`gemini-3.1-flash-lite-image`). Omni defaults to GA `gemini-omni-1.1-flash`; the shut-down Preview is no longer offered (metadata kept for history). Omni settles from returned usage tokens; the only preflight is Google’s 720p conversion, otherwise Unknown and a hard ceiling fails closed. `nano-banana-pro-preview` stays Unknown (no Google-published mapping).

## F — Claude Sonnet 5.5 and the authorities
- Exact contract; exact contracts now outrank every Anthropic family rule for temperature, effort and thinking (a test enforces it over all contracts).
- “Off” is `between_tools` (never `disabled`); xhigh/max use adaptive; the effort lock is **durable** across reload, and a changed effort moves the conversation to adaptive with a visible note. An unlisted Claude id is Unknown, not Sonnet 5’s price.

## G — Truthful model lifecycle
- A model that is merely listed is not Supported; a Supported model needs its **pricing authority resolved** (exact rate, or an explicit `not-metered` declaration for free/local models).
- Notification is separate from qualification: a persisted acknowledgment splits the same discovery records into **Newly discovered** and **Awaiting qualification**. The New Models popover states what “integrated” means (the shared authorities, no page-local model truth).
- The Model Sweep no longer reports a failed Claude list call as “all known”.

## H — Self-Build verification truth (plan §15.5 / §17.14)
- **The hidden Runtime-II verifier no longer collapses outcomes.** The self-test is reported as *not registered*, *skipped*, *threw* (exact safe exception class + message), *timed out*, or *runner unavailable* (an environment fault, not evidence about the artifact). Each requested capability is reported from the **host's own receipts**: *never attempted*, *attempted and denied/failed* (receipt state, safe error code and reason, target model, not-sent-to-provider), *dispatched but never completed*, *completed but schema-invalid*, or *completed*. A guest's self-reported capability list is never proof.
- **The repair worker receives the specific reason.** The verifier's detail flows, uncapped, into the repair brief (`Failing checks:`); a test proves it end-to-end through the production repair queue, with bounded-repair accounting unchanged. Diagnostics are scrubbed (no prompt bodies, no credential-shaped strings).
- **Evidence says which runner produced it.** Every verification records `iframe-browser` or `injected-substitute`; a substituted (Node vm) runner can never satisfy a claim named production hidden-browser verification. The new proofs run the **real `iframeRuntimeRunner`** and real guest shim over a real `MessageChannel` and host bridge inside a deterministic `linkedom` browser emulation, labelled **“production runner code · emulated browser/DOM”** — never described as a real browser (OWNER_SMOKE I remains that proof).
- **Owner-action truth.** `Build LocAI from Plan` now includes `UI / UX Design` (write-capable) alongside Lead, Engineer / Architect, Implementer, V&V / QA and Scribe. A blocked job shows *why* Accept / Accept + Final Review / Reject / Revise are not available (they exist in exactly one lifecycle state, `needs-review`, and unlock only after deterministic verification succeeds) and lists the specific failing checks. Worker reports keep their full text; a long one says its field scrolls, gives the size, and offers **Open large**.
- **Sonnet 5.5 effort lock follows preserved history, not surface names.** A Hub worker that continues a truncated task replays its prior output as an assistant message — a real continuing conversation — so the lock applies there too, keyed by job · role · task and by model. The lock is *derived from the messages*: a request with no assistant history starts a new conversation and clears a stale lock. Hub notices go to the job log, never into the worker's output.

## Not done / limits (be explicit)
- Current qualification is derived from `docs/qualification/v6.7.0-qualification.{json,md}` and the UI summary, generated only by the real Bench. Earlier refused runs remain historical. The final archive is created only by the gated packager, with exact promoted-tree identity and built `dist/`.
- All `selfbuild.gemini.*` claims stay unearned: this was a cloud-engineer build, not a Self-Build run.
- Live smokes and the real-browser Chess check are yours (`docs/V6_7_0_OWNER_SMOKE.md`).
- Reachability of Approve Plan / Stop / Resume / Open artifact rests on the existing mounted suites; Accept · Accept + Final Review · Reject · Revise and the candidate-ZIP gate keep their existing mounted coverage (`tests/recovery-review`, `tests/bench-integrity`), and this build adds the lifecycle predicate + locked-state proof. No general UI crawler was added.
