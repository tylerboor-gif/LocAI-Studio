# v6.4.4 — Provider Completion

> **Superseded by v6.4.4.1.** These source changes landed, but v6.4.4 was not
> owner-runtime-ready: mounting any of the four new Z.ai/Alibaba Generate pages
> triggered a React maximum-update-depth loop in its new external rail publisher.
> The deterministic/type/build results for this version did not prove first-render
> viability. See `V6_4_4_1_ROOT_CAUSES.md` and `V6_4_4_1_CHANGES.md`.

Corrective/completion release. Every item traces to owner-observed runtime
evidence or a source-level root cause in the v6.4.4 plan.

## Qwen Image — the 403, root-caused

The owner's live failure was:

> `403 AccessDenied: current user api does not support asynchronous calls`

v6.4.3.2 had moved the endpoint to multimodal and **left the async header and
the poller in place**. That mixture is the defect: the multimodal endpoint is a
synchronous contract. Half-correcting it cost a paid call to discover.

v6.4.4 makes it one contract end to end — multimodal endpoint, multimodal body,
**no async header, no task id, no poll**, direct multimodal parser.

**Serializer strict, parser tolerant, UI transport-specific.** `n` (1–6 outputs)
is documented for Qwen Image's *OpenAI-compatible* path and is **not** confirmed
for this sync multimodal endpoint, so it is no longer serialized and the output
count control is gone from the surface — a control the transport may ignore is
worse than no control. The parser still keeps every image part the provider
returns, across multiple choices, and the archived record reports the **observed**
count rather than a requested one.

**One parser per transport.** The permissive "try both response shapes" fallback
is removed. Endpoint/body drift now fails loudly instead of being rescued by
another protocol's branch — which is exactly how the original mismatch stayed
invisible.

## Durable results — the GLM "generated but blank Gallery"

Both new creative pages wrote `imageUrl`/`videoUrl` through
`as unknown as HistoryEntry`. The canonical field is `outputUrl`, so a real
generation archived real bytes into a record the Gallery could not display. The
cast is what allowed the wrong shape to compile — and it also hid that
`inputImageUrl` is required.

Now: canonical `outputUrl`, no cast, TypeScript enforcing the contract, and
metadata preserved (provider, model, prompt, negative prompt, size/resolution,
duration, references, origin surface, provider request id, result-set
relationships). `providerRequestId` was added to the contract rather than cast in.

**Cost stays estimated, never settlement** — and deliberately carries *no dollar
figure*, because no first-party rate has been retrieved. An absent number reads
as unknown; a zero reads as free.

## Shell

- **Provider accent reaches the loader.** It had been accepted by the overlay
  since v6.4 and never supplied by this shell, so every Z.ai/Alibaba generation
  animated in the default accent. Sourced from `PROVIDER_TINT`, no literals.
- **Truthful async progress.** Named lifecycle phases plus elapsed time.
  Indeterminate unless a provider returns a real percentage; nothing is derived
  from elapsed time.
- **Result pane scrolls itself** (opt-in `bounded`), so a tall result set no
  longer grows the shell and moves the composer and rail with it.
- **Generation settings reach the pinned rail** for all four new creative routes.
  The rail renders the *same* control nodes the composer does, published by the
  shared shell — one piece of state, not a second implementation. Declarative via
  `railKey`; no page-name list to forget a future surface from.
- **Long provider errors** became a short summary plus a disclosure. Nothing is
  discarded: the payload, status and request id are one click away and scroll in
  their own box. A raw payload used to fill the composer area and push the
  controls you needed off screen.

## Navigation

- **Same-provider navigation no longer plays the space veil**, and clicking the
  current child is a no-op. The veil belongs to changing provider, not to moving
  between a provider's own pages.
- **Accounts joined the destination provider map**, so Generate, Interact and
  Accounts each paint from their own remembered provider. Projects stays out
  deliberately — it is responder-driven, and forcing it in would make the
  Answering picker fight the nav.

## Not claimed

No paid provider call was made. Qwen Image's sync contract and the archival
corrections are deterministically covered and **not** owner-proven. See the smoke
card.

---

# Phase 4 completion and UI corrections

## Wan — provider-native media workflows (§7.4)

Three named modes, mirroring the provider's own documented exclusion rather than
the adapter's type list: **Text → Video**, **Frame-conditioned**, **Reference
media**. `validateWanMedia` remains the source of truth — the modes exist so a
legal shape is chosen up front instead of discovered from a rejection two minutes
into a paid job.

Reference mode now exposes the full verified set: reference images (progressively
revealed up to `WAN_MEDIA_LIMITS.reference_image`, read from the documented limit
rather than a number typed into the page), reference video for extend/edit, and
reference audio. Remaining verified parameters added: seed, prompt extension,
watermark.

**`file` and `link` remain deferred.** The adapter's type can carry them; that is
not evidence of a verified workflow, and a fixture asserts they are not offered.

## CogVideoX — mode discoverability (§7.2)

**Text → Video**, **Image → Video**, **First + Last frame**, named rather than
inferred from which wells you happen to fill. The one documented restriction is
enforced by the mode instead of by a rejection: first+last frame is accepted only
at speed quality, so selecting it picks speed, and switching to quality leaves the
mode rather than letting an invalid request go out. CogVideoX keeps its own 5/10
duration enum — no slider inherited from Wan or xAI.

## Sidebar selection marker

Two defects, one cause each.

**There were two indicators for one piece of state.** v6.4.3 added a
`.nav-provider::before` paddle while `.nav-marker` — the travelling element
`StudioSidebar` measures — was already marking the selected row. Two bars tuned
separately, agreeing only by luck, which is why the selection read as a CSS
accident. The pseudo-element is gone; the parent's selected state is carried by
its accent fill and border.

**The surviving marker was inset, not centred.** `+4` top offset and
`height - 8` were tuned when every row was the same height — they are a fixed
inset, not a centring rule. v6.4.4 made parent rows taller and child rows shorter,
so the paddle rode high on parents and low on children. It is now derived from the
measured row: a clamped proportion of its height, offset so the two centres share
a line. One rule, every row height and nesting level, no per-row offsets.

## New-provider Account clipping

Also mine. v6.4.3.2 made the pinned rail `position: fixed` at a literal **300px**
while the shell reserves `--rail-w` (**272px**) as a grid track. A fixed element
28px wider than the column reserved for it overhangs whatever is beneath — the
Account surfaces were not clipped, they were **covered**. The zone now reads
`var(--rail-w)`, so the track and the element cannot disagree.

Paired with that, those pages get the bounded-scroll chain through
`[data-page-mount]` — the attribute `KeepAlive` actually sets — so their content
respects sidebar and rail bounds and scrolls itself. Geometry and parity only;
nothing about Accounts is redesigned, and the rounded-sidebar visual redesign is
**not** in this build.
