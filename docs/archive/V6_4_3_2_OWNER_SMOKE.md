# v6.4.3.2 — owner smoke card

Three paid canaries, in order. Stop where it stops.

### 1. GLM Image — cheapest single image
Generate → Z.ai → Text → Image, quality **standard**.

Expect: image displays, appears in Gallery, **survives reload** (bytes are local).

The old failure was `mlfile.z.ai` not being on a static host list. That list is
gone; the exact URL Z.ai returns is now what authorizes the fetch.

### 2. Qwen Image — cheapest single image
Generate → Qwen → Image, one output.

Expect: image displays and archives.

If it fails, **read which stage the message names**:
- *"finished the work, but LocAI could not read the result"* → still a parser
  problem. The message now lists the fields the response actually carried —
  send me that line and it is a one-line fix.
- *"could not download it"* → archival, not generation.
- Anything saying the generation already ran means **it has been charged**.

### 3. Wan — only after Qwen archives
2 seconds, 480P, audio off, simple prompt.

### Free UI lap — no spend
- Pin the settings rail, then unpin: **top and bottom edges should not move.**
  Check on the widest window you have; the old ghost strip showed up there first.
- Set Generate to xAI and Interact to GPT. Move between them: the topbar accent
  should follow the destination, and neither should change the other.
- Provider rows should read as parents — accent-filled, heavier — with children
  clearly subordinate. The selection bar should sit inside the provider row.
- Gemini Search should stay centred as the window resizes.
- DeepSeek/Qwen/GLM Tips should mention only that provider.

**Not covered by any automated gate:** every live provider call, all layout, and
the workspace runner against a real project.
