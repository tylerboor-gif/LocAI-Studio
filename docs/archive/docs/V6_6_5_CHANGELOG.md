# LocAI Studio v6.6.5 — Interact: durable conversations, capability truth, conversational images

**Provider offers ≠ LocAI implements ≠ UI exposes. This checkpoint makes those
three truths explicit and keeps them synchronized.**

`utils/interactCapabilities.ts` is now the one place Interact asks what a
provider/model can do. Every capability carries three values — what the
provider's documentation says, what LocAI's transport actually does, and whether
the composer may render a control — and one rule joins them: a control appears
only where our own transport implements the capability and the provider has not
documented it as unavailable. A capability we have not verified with the
provider stays `unknown`, which never renders as "unsupported".

Two contradictions this ended, both found in source before anything changed:

The **Gemini Interact sender was throwing away every image**. It flattened each
turn to a single text part, so an image attachment stringified to
`[object Object]` and never reached Google — while the model supported vision,
the composer offered the paperclip, and the turn was billed in full. The
Projects sender had converted images correctly since v5; Interact simply never
did. It now shares one converter.

The **paperclip and Cmd+V disagreed**. The paperclip was hidden on models
without vision, but the paste handler ran unconditionally, so pasting attached
an image where the control said you could not. Both now read the same verdict,
and an unsupported paste explains itself instead of vanishing into a billed turn.

Qwen and GLM vision is *recorded and deliberately not exposed*: those providers
offer it, but our chat transports do not serialize an image part, and showing a
paperclip that sends a turn with no picture in it is the failure this release
exists to end. Gemini streaming is recorded the same way — the provider streams,
we do not, so nothing in the UI promises tokens.

Provider continuation ids are accelerators, not authorities: LocAI's local
record stays canonical and sufficient to rebuild every turn, and Gemini's
`store=true` default is explicitly not adopted as LocAI policy.

`docs/INTERACT_CAPABILITY_RESEARCH.md` opens the durable three-column ledger,
with first-party URLs and retrieval dates.

## Checkpoint Two — durable conversations, built as a migration

All fourteen Interact surfaces moved onto a durable `ConversationStore` without
rewriting a single provider transport, because every one of them already went
through one hook. Your existing chat per provider was migrated in as
conversation #1 — history, unsent draft and model intact — and its legacy record
sealed as evidence rather than deleted. Siblings keep their own model, settings,
attachments and staged image. Coding became a mode on a conversation; the
standalone Code pages were removed and their history folded across.

## Checkpoint Three — provider work

GPT makes and edits images inside the conversation, with masked inpainting
reusing the Forge mask canvas, up to three labelled preview frames, and local
edit lineage that stays correct with every provider continuation id gone.
Claude's hosted-image-URL drop was fixed. Qwen, Kimi and Z.ai vision was enabled
after a test proved what their transports actually send. DeepSeek's hosted
built-ins are refused because its own docs say they are ignored.

Gemini streaming was attempted and reverted — the shared request gate parses
whole JSON bodies, so an SSE endpoint would have broken every Gemini turn. It is
recorded as unimplemented rather than half-built.

**Owner smokes A–AG are unrun.** No paid provider call was made by the builder.
