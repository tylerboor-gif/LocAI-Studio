# LocAI Studio — Build Plan v4.8.3.2

**Status:** Not building yet — plan only.  
**Base:** v4.8.3.1 (Welcome exit fixed; chips on Compare; rail portal missed).  
**Accumulated from:** every turn since 4.8.3.1 shipped through this note.

---

## A. Confirmed green on 4.8.3.1 (do not touch)

| ID | Item |
|----|------|
| G0 | Welcome exit no longer blanks (ReferenceToVideo `model` ReferenceError) |
| W1 | Welcome hover grace; card → Gallery; Redo → recipe |
| W2 | Redo from Welcome works |
| C4 | PromptDrawerChip on Compare composers |
| C5a | Compare i2i From collection works (placement wrong — see below) |
| T6 | Chat + Roundtable timestamps |
| P | costs.ts July 2026 wiring |
| F | PromptDrawerChip on Forge + unComfy |
| V | CompareVideo height flex |

---

## B. Open defects for 4.8.3.2

### B1 — Compare settings never land in StudioRail (P0)

**Symptom:** Chips on the pill; right rail still shows empty note (“This page's own controls sit in the bar at the bottom of the canvas”).

**Root cause:** Portal targets `projectSettingsRailEl`, which was built for Project workspaces. On Compare in Studio mode that host is not the StudioRail panel slot, so `hasPanel` stays false and the empty note wins.

**Fix direction:**
1. Mount a dedicated Compare rail host **inside** StudioRail’s panel children (same contract as `ChatConfigPanel` in the rail), or pass Compare settings as App-level rail children when `page === 'compare'`.
2. Portal (or render) chat + generate settings into that slot only.
3. Smoke: open Compare chat and t2i — rail must show models / temp / tools / MCP (chat) or model / aspect / quality (generate); empty note must disappear while Compare is active.

### B2 — Chip row + helper interaction (P0)

**Symptom:** Helper text sits as a permanent second band under the field; chips and helper both show forever.

**Desired (Ty):**
- **One row for chips/helper.** Helper is the empty state of that row. When settings are configured, **chips replace the helper** on the same row — not helper + chips.
- Chat: “Models, temperature…” (or equivalent) on the **same row as PromptDrawer**, justified toward the generate button — not a lonely line under the textarea.
- Generate: same rule for “Model and size options…”.
- Gemini / Kimi / MCP group must stay **justified** like the old three-column select layout (xAI | GPT | Gemini+Kimi), not a wrap pile on the right.

### B3 — Gallery focus sticks (P1)

**Symptom:** After Welcome card → Gallery, that entry’s detail opens again every time you return to Gallery.

**Mechanism:** App sets `galleryFocusId` and never clears it. Gallery effect depends on `focusId` and re-opens detail + scroll whenever Gallery mounts with the same id.

**Fix:** Clear on consume — Gallery callback `onFocusConsumed()` or App clears `galleryFocusId` after first apply (effect with empty deps once detail opened). Do not leave sticky focus in App state.

### B4 — Compare i2i ReferencePicker placement (P1)

**Symptom:** “From collection” sits under the source pane near result cards; reads as a third result control.

**Fix:** Move above the source pane (or into the source header row). Behavior unchanged.

### B5 — unComfy LoRA still fails (P0) — prior “fix” did not solve the user’s case

**Attached console (post–4.8.3.1):**
```
WARNING lora key not loaded: lora_unet_single_blocks_…modulation…
INFO Requested to load Flux2
ERROR lora diffusion_model.double_blocks.0.img_mlp.0.weight shape '[18432, 3072]' is invalid for input of size 37748736
```
(same class of shape errors as the first report)

**What 4.8.3 actually changed:**
1. Graph inputs: full `LoraLoader` gets model + clip + strength_model + strength_clip; `LoraLoaderModelOnly` stays model-only.
2. `explainComfyError` maps `ERROR lora` / `single_blocks` / `double_blocks` to plain language.

**What it did not change:** Tensor compatibility. Comfy still applies the LoRA weights to the loaded UNET. If the file was trained for a different architecture or Flux revision (e.g. Flux.1 LoRA on Flux2, or different channel width), Comfy logs WARNINGs for unmatched keys and ERRORs on shape — **that is correct failure, not a missing strength_clip.**

**Honest constraint:** No client-side graph tweak makes an architecture-mismatched LoRA load. The internet “solves” this by matching LoRA ↔ checkpoint family, or using a loader node that targets that family.

**Plan for 4.8.3.2 (address, don’t claim fixed):**
1. **Verify** the user-visible error path: failed job must show the plain-language architecture message in the unComfy page error UI, not only console spam. If `explainComfyError` is not on the path that surfaces this failure, wire it.
2. **Settings rail copy** under LoRAs: short note — “LoRA must match the loaded UNET family (e.g. Flux2 LoRA with Flux2; SDXL LoRA will not load on Flux).”
3. **Optional hardening:** if Comfy reports both WARN key-not-loaded and ERROR shape on the same run, collapse to one user message (architecture mismatch) instead of a wall of tensor lines in the UI.
4. **Do not** invent a second LoRA node chain that “might” accept wrong tensors — that wastes GPU time and still fails.

If Ty’s LoRA is known-good for that exact Flux2 checkpoint in ComfyUI’s own UI, then we dig graph order (LoRA after wrong loader). That is a separate, evidence-based investigation — bring one working Comfy workflow JSON if possible.

---

## C. Gallery behavior — accurate summary (not a new redesign in this patch)

**What Welcome card → Gallery does today (4.8.3.1):**
1. Sets `galleryFocusId` + navigates to Gallery.
2. Gallery already loads the **full meta index** from IDB (`meta:` keys) into `records`.
3. UI shows pages of **`PAGE_SIZE = 60`** with a **Load more** button (+60 each time).
4. Deep-link effect: if focused entry index ≥ `shown`, it **expands `shown`** to `ceil((idx+1)/60)*60` so the card exists in the DOM, opens **detail**, and scrolls to it.

So yes — more tiles can appear before you hit Load more when the Welcome target sits deep in the archive (e.g. entry #200 → shown jumps to 240). It is **not** “load only up to that entry and stop”; it is “grow the current page window far enough to include the target,” then Load more continues in steps of 60 until the filtered list ends. That is why you still eventually hit a stop (end of filtered set).

**What it is not:** virtualized infinite scroll. Full redesign (virtualization, windowed DOM, no multi-hundred mount) remains **earmarked** for the Gallery overhaul with mockups first — not 4.8.3.2 scope beyond **clearing sticky focus (B3)**.

---

## D. Explicit non-goals for 4.8.3.2

- Roundtable siderail surgery  
- Gallery virtualization / endless-scroll redesign (mockups first)  
- Changing multi-coloured Compare generate buttons  
- Claiming mismatched LoRAs will generate successfully  

---

## E. Proposed sequence when building

1. **B5** — Confirm unComfy error UI path + LoRA help copy (no false “fixed”).  
2. **B1** — Real Compare → StudioRail panel slot; smoke chat + t2i.  
3. **B2** — Chip/helper one-row contract + justification.  
4. **B3** — Clear `galleryFocusId` on consume.  
5. **B4** — ReferencePicker above source pane.  
6. Package **v4.8.3.2**, handoff + architecture notes; supersede prior patch notes.

**Gate after every step that touches keep-alive or App shell:** Exit Welcome → real page.

---

## F. Smoke checklist (4.8.3.2)

1. Exit Welcome → not blank  
2. Compare chat: rail shows models / temp / tools / MCP  
3. Compare t2i: rail shows model / aspect / quality / size  
4. Chip row: helper **or** chips, not both; Gemini group justified  
5. Welcome card → Gallery opens entry once; leave and return → no forced re-open  
6. Compare i2i: From collection **above** source  
7. unComfy: deliberately wrong-arch LoRA → plain message in UI; console may still log Comfy ERRORs  

---

*This document is the running plan. Next user turn: amend in place until “go.”*
