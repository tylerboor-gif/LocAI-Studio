# LocAI Studio v6.6.5.2 — Interact completion, wire truth, diagnosis cost, visual triage

A corrective completion pass over v6.6.5.1. Architecture is unchanged. What changed is that several things the last release *showed* now actually leave on the wire, and the sidebar no longer lists every sibling as if it were a page.

## What was lying

**GPT image options stopped at ChatOptions.** The composer built `action`, `partial_images`, `input_image_mask` and references. `sendChatViaResponses` ignored them and sent `{ type: 'image_generation' }`. Lineage then recorded the UI intention. The sender now consumes the built tool and attaches references to the last user turn. Lineage reads the submitted contract.

**Diagnosis policy lived in the Ticket sheet only.** A diagnosis into a Grok chat that had Code Interpreter on inherited it. The screenshot of four Code Interpreter receipts on a ticket that said the attachment was kept local is that bug. Policy now rides Ticket → handoff → conversation → that send only, and defaults stay Memory off / Code Interpreter off.

**Ticket preview needed a model the route did not have.** Choosing "Diagnose in Interact → GPT" hid the estimate. The sheet now has an explicit diagnosis-model selector, defaulting to a known model for that destination, overrideable for one turn.

**DeepSeek still serialized hosted `web_search`.** The resolver already said no. The serializer and the tool catalog now agree.

## What was presented wrongly

The rail listed every sibling plus empty New chat rows, and Coding looked like a different chat type. Each provider now shows one current conversation name, a picker (active first, archived collapsed), an active count on the provider parent, and `+ New Chat` as a prospective sibling (persistent + on touch).

Image Auto/New/Edit no longer sits in the primary composer row. It is a compact non-wrapping summary: `Image: Auto · Refs 2 · Partials 3 · Mask`, with a drawer when opened.

Project and Roundtable chips: unselected has no checkmark; selected has fill, border and a check.

## Qwen / Z.ai

Qwen Web Search is `enable_search: true` on the OpenAI-compatible chat/completions path LocAI already uses.

Z.ai Web Search is the documented `tools[]` entry `{ type: 'web_search', web_search: { enable, search_engine: 'search-prime' } }`.

Qwen File Search is deferred (needs a DashScope knowledge base LocAI does not own). Z.ai remote MCP is deferred (client SSE server, not LocAI's provider-side MCP tools array).

## Owner smokes

Unrun. See `docs/V6_6_5_2_OWNER_SMOKE.md`. No paid builder calls.
