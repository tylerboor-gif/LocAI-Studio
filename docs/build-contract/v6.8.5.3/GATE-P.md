# v6.8.5.3 Gate P — Composer fidelity  (STOP: owner visual review)

## Confirm step (finding not re-litigated)
By code: with "Show horizon" off, `horizonCanvas.setHole(null)` removes `data-tai-horizon`, so `.surface-field` is unmasked and its own `u_void` bend shows. With the horizon on, the 78% core of the ellipse is masked, and the horizon (which had **no** `u_void`) drew the lattice under the composer. That matches §4.1. A live toggle was not possible in this container: headless SwiftShader cannot produce TAI's first frame within the 4 s deadline, so the horizon never activates here (see limits).

## What changed
- **One shared void.** `src/surface/voidGlsl.ts` (`voidSample`, `voidRimColor`) is spliced verbatim into `field.glsl.ts` and `horizonShader.ts`. Both renderers pack the same uniforms from the same claim through the same `cellRelativeVoid`, so the bend is identical across the horizon handoff band. The 6.8.5.2 composer-strip CSS mask handoff (`--tai-composer-*-mask`, `voidHandoffMasks`) is retired.
- **True bend.** Samples now move *inward* (`s(d) = d − push·fall(d)`, slope ≥ 1), so cells compress and roll over the lip instead of stretching into rectangles. Inside the band the horizon's own lens and swirl yield (`sv = mix(sv, v, rim)`), and cells fade into the opening (`vFade`). The Lit Canvas2D mirror (`displaceLatticePoint`) is flipped to match.
- **Envelope.** `VOID_ENVELOPE` goes from 22/16 (max 24/18) to **85/34 (max 96/40)**. `cellRelativeVoid` now gives a 2.5-cell band and a 1.0-cell push (≤ 0.45 of the band). Tests that pinned the old values were updated deliberately.
- **Edge light.** Cool rim along the straight run, warm at the rounded ends: peach/salmon in light theme, amber-pink in dark. This is applied in both shaders and in the CSS lip gradient. The black aperture and thin reflected lip are unchanged (still one opaque aperture).
- **Width.** `.taui-conversation` changes from `min(840px, …)` to `min(1260px, calc(100% - 24px))`.
- **No floating "Choose image".** TaiImageDrop keeps its hidden picker, drag/drop and radial. Its only visible text is now a transient hint while dragging or reading. A new `+` button (aria-label and tooltip "Attach image") in the composer row, full and Mini, opens that same picker via `components/tai/taiAttach.ts`. The Mini orb is also a drop target now (same component). The existing round ↑ send button is reused, not duplicated.
- **Voice and Destinations menus.** The new `taiComposerMenuRect` opens the menu above the composer opening, aligned with its pill, clamped to the viewport, with internal scrolling. The old "beside the stage" avoidance (`composerMenuAvoid`) is removed. Semantics, keyboard navigation, Escape, focus return, outside click and refresh are untouched.
- No new canvas, context, pass or per-pixel JS. The horizon wakes on void changes (`subscribeVoid`).

## Measured (headless Chromium, Test Lab; before = Gate A tree, after = this tree)
| Viewport | Left pane rect (before = after) | Centre column | Composer before → after |
|---|---|---|---|
| 3440×1440 | x272 y215 w250 h1213, identical | 2856 | 840 → **1260** |
| 1920×1080 | x272 y215 w250 h853, identical | 1336 | 840 → **1260** |
| 1440×900 | x272 y215 w250 h673, identical | 856 | 832 → 832 (clamps to centre − 24) |

1260 px does not fit only when the centre column is narrower than 1284 px (with the default rails, a window below roughly 1700 px). There it clamps to `100% − 24px`.

Screenshots (Surface Field path only; the horizon is inactive in headless): `gate-p-3440x1440-light.png`, `gate-p-3440x1440-dark.png`, `gate-p-1920x1080-light.png`, `gate-p-1440x900-light.png`.

## Tests
- NEW `tests/mounted-ui/v6853-composer-fidelity.tsx`: PASS. Covers shared-envelope parity, the 1260 clamp, menu anchoring geometry, "+" reaching the same picker, no floating "Choose image", and the transient drag hint.
- Updated deliberately: `tai-void-composer` (inward sampling, new envelope, shared GLSL) and `tai-companion` (allows the pure surface imports and `taiAttach`): PASS.
- All mounted-ui files matching tai*, taui, test-lab, v6835, v684, v6853 and app-root: PASS. `tsc -b` clean.

## Known limits / for the owner review
- **Horizon-path pixels are unverified here** (no GPU first frame in the container). The owner-Mac review at 3440×1440, light and dark, is required (plan STOP).
- Rim brightness and warmth are first values sampled from the reference render; expect tuning against it.
