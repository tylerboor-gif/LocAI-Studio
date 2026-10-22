# v6.8.5.2 — approved composer-only visual reference (owner, 2026-10-22)

**Status:** Approved **concept image** for the *Full and Mini Universal Composer only*. Not a working-app screenshot, not a deterministic visual PASS, and **not a redesign authorization** for TAI, his sphere/Event Horizon, Lab stage, sidebar, whole honeycomb background, model interface, Senses, or Governor.

## Original approved two-panel image

**The original PNG bytes are NOT YET COMMITTED to Git.** This source-linked record documents the owner's approved rendering and required image hash; do not substitute a generated recreation or claim the file was uploaded.

- Intended repository path: `docs/build-contract/v6.8.5.2/evidence/composer-void/approved-composer-void-light-dark.png`
- Original generated file: `a_wide_split_screen_ui_concept_render_in_a_futuri.png`
- Original image SHA-256: **`37d082d48e2ed158042131f28866dcca0448af8fa0faac9feb2d3e2f12ef2a97`**
- Original PNG dimensions: **2129 × 738**, RGB; size: **1,932,915 bytes**
- ImageGen metadata ID: `ababaa83-64af-4c26-b74e-ff51a1809d38`
- Source: approved image in the owner's ChatGPT LocAI planning conversation, October 22, 2026.
- Required transfer: upload those *exact bytes*, check `shasum -a 256 approved-composer-void-light-dark.png` matches the value above, and commit image to the intended path. **Do not use a repository-rendered placeholder in place of the original PNG.**

## What the owner approved — exclusively for the composer

- The editor is an elongated, gently irregular rounded-rectangle/capsule **negative-space opening BELOW the page's honeycomb surface**, not a black card floating ON TOP of it, and not a perfect oval or TAI-like sphere.
- Composer interior is **absolute black `#000000` in light AND dark themes**; white readable caret/text and sane pill controls in the aperture.
- The honeycomb cells in **only the immediately adjacent first row** bend/pinch toward the aperture and lose visibility at its edge, like a thin localized spaghettification band. **The rest of the background remains unperturbed.**
- A readable narrow, neutral, restrained illuminated lip indicates depth; preserve contrast in dark mode without a prominent continuous bright-blue photon ring competing with TAI. Light theme must also read as a physical opening.
- **One cohesive footer row**: Destinations, human-readable compact Voice control, Check Readiness, compact passive status text; optional contextual primary action only when eligible. No second reserved status row, empty disclosure caret, uncontrolled popovers, uneven/orphaned buttons.
- Full composer has visually balanced desktop width, subordinate to the main TAI orb; Mini uses the same opening language and responsive constraints.
- Do **not** copy the concept's stylized TAI rendering, ornamental stage, rails, fake HUD stats, or lighting patterns into product. Those are illustrative framing only.

## Source-audited corrective issues (owner acceptance still failed at freeze)

- `src/components/LabComposer.tsx` creates separate `.taui-composer-bar` and `.taui-composer-status` DOM blocks, so buttons and status cannot share the intended horizontal footer. It renders `<details><summary>...</summary></details>` with *no expandable content*: an empty, misleading native caret.
- `src/styles/71-v6852-void.css` gives the main shell a `740px` maximum and a separate fixed `34px` status row. The current rim/glow treatment is too weak to pass owner's in-context Lit visual inspection.
- `src/surface/voidField.ts` defaults to `44px` band/`22px` displacement; the intended treatment should be visibly **tighter, at most roughly the first adjacent hex row**, retuned against the actual Lit lattice cell spacing and the owner's screenshots.
- `src/components/tai/TaiCompanion.tsx` mounts transparent `.tai-dock-summon` as an overlaid sibling above the 3D host. `taiScene.ts` listens for pointer hover/down/up on the underlaid host; the overlay intercepts them. Owner reports no Mini orb hover/click VFX. Preserve deliberate click-to-summon but restore hover-only visual responses and click visual feedback. This overlay originated in Opus's E3 source; Sol retained it.
- See [GitHub issue #69 source RCA](https://github.com/tylerboor-gif/LocAI-Studio/issues/69#issuecomment-6349591862).

## Visual acceptance contract

A code path labeled `geometry`, an intensity formula, or shader source assertion does **not** establish visual acceptance. Owner must see a credible thin pulled-in seam around both composers at native UI scale with Lit selected, in light and dark; TAI must remain dominant, no broad second gravitational field, and the UI must keep its one-row footer and existing session/financial authority.

This evidence document exists on a separate evidence branch so **qualified main and the corrective engineering branch are not moved**. It does not authorize coding, model spend, full-grid qualification, or Gate F promotion. The PNG transfer is still incomplete.
