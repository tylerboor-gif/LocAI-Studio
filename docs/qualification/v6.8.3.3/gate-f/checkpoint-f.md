# v6.8.3.3 Checkpoint F — Gallery entry radial preview (#19) · PREVIEW / NOT PROMOTED

**Disposition: PREVIEW DELIVERED — OWNER ACCEPTANCE REQUIRED.** #19 is not closed and not graduated. The production Gallery Send-To button array is unchanged (tested). There is no TAI image drop (#33), no auto-send and no spend.

## What was built

- `src/components/GalleryRadialPreview.tsx`: a card mirroring the real Gallery entry detail (`Gallery.tsx`): 560 px card, 260 px contained image, mode/date, prompt box, model/aspect/size, collections. The per-provider Send-To groups are replaced by **one** `➚ Send To…` control. Use prompt / Copy prompt / View full are shown disabled ("preview").
- It **composes the existing `RadialSendTo` engine** via a small host seam (bound read-only source, host card, destination builder, boundary line). The state machine, geometry, list fallback, source slots and receipt are the same code; Test Lab's rehearsal remains the default view.
- **Vision chat**: inside **existing** provider sectors only, one `Chat · image input` route:
  - handler = Gallery's existing `onAttachToChat(uri, 'xai'|'gpt'|'gemini'|'kimi')`;
  - eligibility = the provider's eligible **Interact** roster × `resolveInteractCapabilities(provider, model).inputImage.uiExposes` (the transport must really send images for that exact model);
  - Z.ai / Alibaba have no Gallery→Chat handler, so their chat route shows as unsupported with that reason. Kimi (handler, no sector), Anthropic and DeepSeek get **no new sectors**; the preview notes say so.
- Receipt (draft only): provider, route, destination surface (Generate vs "Interact chat · image input (draft only)"), source, placement, eligible models, real handler, prefill reason, and **Egress · charge: None · $0**.
- Source: the newest real Gallery image from IndexedDB (read-only) if one exists; otherwise a clearly labelled **FIXTURE** image. This cloud browser has no Gallery, so every capture here is FIXTURE.
- Mount: Test Lab → Radial Send To → **"Gallery entry preview · not promoted"** (no new experiment tab).

## Browser evidence (`gate-f/shots/`)

| Viewport | Theme | Layout | OpenAI routes | Escape returns focus to Send To | Page scroll |
|---|---|---|---|---|---|
| 1920×1080 | dark | radial | gpt-image, gpt-edit (unavailable: no key) · gpt-video (retired) · chat:openai (unavailable: no key) | yes | none |
| 1440×900 | light | radial | same | yes | none |
| 900×900 | dark | list fallback | same | yes | none |

Choosing an unavailable route explains why ("OpenAI · Chat · image input: No key saved for this provider yet.") and produces no receipt. With a connected provider (deterministic fixture in the test), choosing Chat gives a draft-only receipt naming `onAttachToChat(image, 'gpt')` and the exact image-input model.

## Owner test (three steps, on your Mac)

1. **Test Lab → Radial Send To → "Gallery entry preview · not promoted".** Check that the card reads like your Gallery entry (your newest image, read-only) with one **Send To…** control.
2. **Send To… → hover or arrow to a provider.** Check the donut sectors and glyph ring, the source-slot ring (e.g. xAI Multi Edit / Video Composer), hover/focus labels, list view on a narrow window, and the 💬 *Chat · image input* route: available only for providers whose connected Interact models accept images.
3. **Choose a route.** Check that you get a receipt that says **None · $0** and nothing opens or sends. Escape backs out level by level. Then tell us **approve** or **adjust**. Production Gallery replacement and #33 wait for that.

## Tests executed

| File | Result |
|---|---|
| `tests/mounted-ui/gallery-radial-preview.tsx` (new): capability-checked chat routes, no new sectors, handler mapping, mounted preview → draft receipt, zero network, zero Gallery writes, source-static promotion lock | PASS 3/3 |
| `tests/mounted-ui/radial-wheel.tsx`, `radial-slot-closure.tsx`, `test-lab.tsx` | PASS |
