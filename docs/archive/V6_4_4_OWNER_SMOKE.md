# v6.4.4 — owner smoke card

> Superseded. Do not certify v6.4.4 from this card: owner testing found a
> first-mount React loop on the new Generate pages. Use the v6.4.4.1 owner smoke
> card after installing the recovery build.

Minimal spend. Stop where it stops.

## Smoke 1 — free shell lap (no provider calls)

- Set Generate to xAI, Interact to GPT, then open Accounts. **Each should paint
  its own provider**; moving between them must not repaint the others.
- Inside one provider, click a sibling page (Image → Video): **no fade veil**,
  drafts/results intact. Click the page you are already on: **nothing happens**.
- Open a new creative page: **generation settings appear in the pinned right
  rail** as well as the composer. Change a value in one — the other follows,
  because they are the same control.
- Start a generation and watch the loader: **provider-coloured**, naming a real
  phase (Submitting / Retrieving) with elapsed seconds, and **no percentage**.
- Make a result set tall: **the result pane scrolls, the composer and rail stay put**.
- Pinned rail still full height (protecting the v6.4.3.2 pass).

## Smoke 2 — GLM Image (cheapest single image)

The one that previously generated but left a blank Gallery card.

1. generation succeeds
2. result appears on the page
3. **Gallery card shows a visible preview**
4. **lightbox opens**
5. **reload still shows it**
6. metadata/receipt look sane — cost should read as *estimated with no figure*,
   not as $0

## Smoke 3 — Qwen Image (cheapest basic T2I)

Only after Smoke 2. One result, no references, prompt extension off.

Previously: `403 AccessDenied: current user api does not support asynchronous
calls`. That header is gone; this is now a plain synchronous call.

Confirm: request succeeds → result parses → archives → Gallery preview/lightbox
→ reload survives.

**If it fails, read which stage the error names.** "Finished the work but could
not read the result" means the generation was charged and the parser needs the
field list in the detail pane — send me that line. The detail is behind *Show
detail*, not lost.

**One open question this settles for free:** whether the sync multimodal endpoint
returns more than one image. We no longer ask for a count; if more than one comes
back the parser keeps them all and the record reports the real number.

## Smoke 4 — optional Qwen reference/edit

Only after Smoke 3. One minimal reference case.

## Smoke 5 — Wan

Only after Alibaba image/archive is proven. Minimum duration, lowest resolution,
audio off.

## Smoke 6 — CogVideoX

When you choose to certify the Z.ai async lifecycle.

**Do not repeat:** plain Qwen text, or the Qwen Projects source-tool canary.
Both are already live-proven.
