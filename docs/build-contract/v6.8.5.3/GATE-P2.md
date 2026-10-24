# v6.8.5.3 Gate P review corrections (addendum 2026-10-23)  (STOP: owner visual review before Gate B)

Built against branch HEAD `a1f7749` (Gate P), not the v6.8.5.2 snapshot the addendum quotes. Differences from the addendum's code pointers: `PANES` already had `[role="alertdialog"]` / `[aria-modal="true"]` (Gate A); the Gate P CSS lip (warm-ended ring) and shared void GLSL were the current state replaced here. No Gate S/A/P work was reverted.

## Part 1: Mini TAI placement v2
**Confirm step (current HEAD, headless Chromium, 3440×1440):** on Interact, Generate and Compare, `data-tai-dock-placement` was `"clear"` while the orb sat on the composer textarea. On Compare a page `DIV` painted above TAI. In every space the orb sat at the same bottom-left spot (259, 1205). Cause confirmed: composers weren't obstacles, the search was first-fit and bottom-left first, and stacking varied per space. The fixed Generate command bar also sits at z 50, which tied with and beat the dock's old 55 → 50 attempt.

**Changes (`useTaiDock.ts`, CSS, composer roots):**
- **Hard obstacles:** existing panes, `[data-tai-avoid]` (added to the Interact/Chat, Compare ×2, Projects, Roundtable, Generate `FloatingCommandBar`, Hub and Test Lab composers), `[role=toolbar]`, `.topbar` and `.floating-command-bar`. Generic guard: every visible `textarea` / text-like `input` / `[contenteditable]` is hard (4 px pad), together with its recognisable composer container. Decision Lab and Gallery text fields are covered by this guard. TAI's own dock and whisper composer are excluded.
- **Soft obstacles:** `[data-tai-soft]`, images, video, canvas, tables, pre, text blocks, cards, bubbles and messages, capped at 400 and ignoring full-page backgrounds. Overlap counts as a penalty, not an exclusion.
- **`taiDockPlan` (pure):**
  - Candidates come from hard edges, corners and edge midpoints, plus every spot a larger orb could use.
  - Any candidate touching a hard obstacle is rejected. The rest are scored: soft overlap + 0.5 × distance from the last spot × size (hysteresis) + a small wall/corner bias.
  - Sizes 164 → 96 → 64 → 48: the largest size that covers nothing wins. Otherwise the least crowded spot at 64; 48 only as a last resort.
  - The current spot is kept while it stays hard-free and the alternative isn't clearly better (more than 25 % of its footprint).
  - The footprint is the orb plus ring (1.1×) plus the status/actions stack. No hard-free spot gives `no-safe-region`, and the last placement is kept.
- **Re-measuring:** hard elements are watched with ResizeObserver, so a growing composer moves TAI only if it now overlaps him. Typing never triggers a move. The cost of each placement is published as `data-tai-dock-cost-ms`.
- **One layer rule:** `--tai-dock-layer: 48` and `--tai-composer-layer: 58` (`[data-tai-avoid]`). A forced overlap check puts the composer above TAI on Interact, Generate (T2I, I2V), Compare, Hub and Gallery.

**Browser matrix (headless Chromium; Interact, Generate, Projects, Compare, Roundtable, Hub, Decision Lab, Gallery and Accounts at 3440×1440, 1920×1080, 1440×900 and 900×800; Interact/Generate/Compare/Hub/Decision Lab/Accounts also with a 6-line draft at 3440×1440 and 900×800):**
- The orb + ring never intersected a visible text-entry control.
- TAI was topmost at his own centre everywhere.
- After the 6-line draft, the orb never overlapped a textarea.
- Placement cost was 0.4–3.6 ms (budget 4 ms).
- Accounts resolves to `least-crowded` at 96 px.

Not exercised in this environment: pinned versus unpinned rails, and an open dialog. Both are covered by the unit tests (dialog = no safe region).

Screenshots, one per space at 3440×1440: `gate-p2/space-3440-*.png`.

## Part 2: The composer as a void under the backdrop
- **Lighting flipped:**
  - The outer halo shadows and the full-perimeter ring are gone.
  - New: an inner wall shadow `inset 0 10px 14px -6px rgba(0,0,0,.95)`, a hairline of page thickness, and an underlight ≤ 6 px below the lip.
  - New: a 1.5 px lip on the bottom ~55 % of the perimeter only, cool-white at the centre and warm at the ends (peach in light, amber-pink in dark). Nothing along the top.
- **Interior depth:** a `#000` → `#05071a` gradient plus a static deep hex lattice (20 px cells against the 34 px surface, stroke `rgba(140,170,230,.10)`). It is strongest at the bottom centre and fades to black at the top and sides. It is pure CSS, so it works in every tier, with reduced motion, and in the Mini whisper composer.
- **Bend all around (`voidGlsl.ts`, shared by the Surface Field and the horizon; Lit mirror updated):**
  - Falloff `(1 − d/band)³`. Compression is strongest at the lip on every side (slope 1 + 3·push/band) and exactly 1 at the band edge, so it never folds.
  - Lines fade to zero over the last third of the band, so the lattice descends into the opening.
  - TAI's lens yields over the whole band, not only the lit part.
- **Light from the void:** rim light on the nearest cells only on the bottom half and the ends; top cells stay plain. The lip brightens only while the composer has focus (`:focus-within`). There is no idle shimmer.
- **Contents:** pill borders are `.08` at rest and `.22` on hover/focus.
- **The `+` attachment button now sits left of Destinations**, per your note.
- **Tuning:** every knob is a CSS custom property (`--void-floor`, `--void-deep-cell`, `--void-deep-reach`, `--void-wall-shadow`, `--void-lip-*`, `--void-underlight`, `--void-pill-border*`).
- No new canvas, context or pass.

Before/after 2× crops of the left end, middle and right end, light (top row) and dark (bottom row), at 3440×1440: `gate-p2/composer-before-ends-middle-2x.png` and `gate-p2/composer-after-ends-middle-2x.png`.

## Tests
- NEW `tests/mounted-ui/v6853-dock-placement.tsx`: PASS. Covers hard never overlapped, least crowded and no worse than the old bottom-left, shrink before covering, crowded → 64 px, dialog → no safe region, hysteresis without oscillation, grown composer → moves, every text entry hard, the layer rule, and tagged composers.
- `v6853-composer-fidelity` (+ `v6853.p2.void_under_the_backdrop`) and `tai-void-composer` (cubic falloff, background-color) were updated deliberately: PASS.
- All mounted-ui files matching tai*, taui, test-lab, v6835, v684, v6853 and app-root: PASS. `tsc -b` clean.

## Known limits
- The lip is applied only while the composer has focus; it does not yet react to typing or playback marks.
- Lighting assumes light from above (addendum). If you prefer a void that glows from within, items 1 and 4 invert.
- Headless software rendering only. Real GPU/Mac pixels still need your review.

## Owner sign-off notes (Gate P approved pending these) — implemented
- **No diminishing Mini:** the size ladder is now 164 → 144 → 128 px (floor 128; was 164/96/64/48). He still reacts to crowded spaces, only within that range.
- **Move:** a new **Move** button sits between Restore and Close. It opens a light preview sphere that follows the pointer (or arrow keys, Shift for larger steps); TAI does not move yet. The sphere turns red over a composer, rail or dialog and refuses to land there. Click / Enter places, Esc or right-click cancels, and focus returns to Move. Placing warps the Mini with the minimize/restore curve (560 ms `cubic-bezier(.2,.8,.2,1)`), carried by the horizon's in-transit warp. The spot is kept as `data-tai-dock-placement="owner"` across routes until a hard obstacle (a composer) claims it. Orb hover/click and composer-on-click are untouched. Evidence: `gate-p2/move-preview-sphere.png`, `gate-p2/move-after-warp.png` (orb centred on the chosen point, 1300,400).
- **Square energy box:** the Mini bloom composite (`taiScene.ts` `compactComposite`) faded by a SQUARE edge distance (`min(vUv.x,1-vUv.x,…)`), introduced with v6.8.5 voice closure Gate C (`0a557f3`). It is now a radial fade inside the photon ring, plus a circular CSS mask on the Mini canvas, so the no-bloom tiers are covered too.
- **Hexes fall inward:** the void profile now samples OUTWARD, `pull(t) = (1−t)²(1+4t)`, push ≈ 0.4 cell (14 px; max 18). The ring nearest the lip has slipped over it, the next cells are drawn toward the hole and compress at the lip, and the pull eases to zero with zero slope at the band's edge (outer slope ≥ 0.66: no stretched rectangles, no fold). Shared by the Surface Field and the horizon; the Lit mirror is updated. Evidence: `gate-p2/composer-signoff-inward-2x.png`.
- Tests: `v6853-tai-host-lifecycle` (Restore · Move · Close order, invalid spot refused, Esc cancels, valid click → owner spot, session untouched), `v6853-dock-placement` (floor 128), `tai-void-composer` / `v6853-composer-fidelity` (inward pull profile, envelope 85/14/96/18): PASS.
