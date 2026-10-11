# LocAI Studio v6.6.5.1 — Interact completion, provider truth, diagnosis cost control

A corrective completion pass over v6.6.5. The durable conversation store, the
Coding substrate, exact-conversation handoff and the local-first capability
model are unchanged; this finishes the production wiring they were missing and
makes what can spend money say so first.

## What was claimed and was not reachable

**The conversational image panel was never mounted.** v6.6.5 built
`ConversationImagePanel`, `interactImaging` and the MaskCanvas reuse, and
rendered none of it in a production surface. It is now in the composer, gated on
the capability resolver.

**The partial-image event was never handled.** The shared send path had cases
for `in_progress`, `generating` and `completed` but not `partial_image`, so no
intermediate frame ever arrived. It is handled now, and deliberately routed away
from the path that files a Gallery asset: a partial is a picture that is still
wrong, and must never become one's lineage parent.

**The mask was the wrong encoding.** `MaskCanvas` exports a black-and-white
luminance mask for the Forge backends. OpenAI reads the alpha channel —
transparent where it may edit. Sending the former as the latter is a fully
opaque mask with nothing to edit, and the turn returns looking like the request
was ignored. `imageMask.ts` converts, sized to the target, and refuses an empty
mask rather than sending a no-op.

**DeepSeek did not stream.** `deepSeekStreamDelta` exists; the production sender
asks for `stream: false`, so it is never reached. A parser without a caller is
not an implementation. The registry now says so.

## What was broken

**Ticket drafts died on navigation.** The sheet was mounted as
`{open && <TicketIntakeSheet/>}` and held every field in its own state, so
closing the overlay — or any topbar re-render, which includes switching
conversation, provider or space — took the draft with it. The draft now lives
outside React and clears only on a successful create or an explicit discard.
Attachment **bytes** persist too.

## What was presented wrongly

Sibling conversations were durable and rendered as faint page-body pills. They
now sit in the navigation rail under the provider that owns them, because
provider → siblings → selected conversation is a navigation hierarchy. `+ New
Chat` is a prospective sibling that reveals on hover or focus. The Chat/Coding
control is a real segmented control, and the inactive mode no longer reads as
disabled. Project and Roundtable files are selectable chips in one shared style,
each carrying its canonical record.

## What is new

Diagnosis has its own budget instead of inheriting chat tool state: memory and
code interpreter off by default, a capped tool-round count, and a configurable
spend ceiling. Before it runs, a preview shows the model, estimated input size
and base cost, included images, repository evidence, what stays local, the tools
enabled and the ceiling. Opening it calls nothing. With no evidence selected it
refuses and says what is missing rather than paying for a guess. A cheaper model
is recommended visibly and never substituted.

The Code presets — Engineer, Reviewer, Debugger, Architect, Refactor, Concise —
follow the conversation's mode, using the original constants from the folded
Code surfaces.

## Deferred, explicitly

Gemini streaming and the Gemini Interactions migration. Both require the shared
`inferenceFetch` request path to grow a streaming mode, which is broader than a
corrective pass. Qwen/Z.ai/Kimi selective tool uplift beyond the proven image
path is also carried forward.

**Owner smokes A–J are unrun.** No paid provider call was made by the builder.
