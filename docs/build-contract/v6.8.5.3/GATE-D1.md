# v6.8.5.3 Gate D1 — Hex Tunnel visual proof  (STOP: owner visual review before D2)

## What was built (one canvas, no new renderer)
- **Tunnel mode in the existing horizon canvas.**
  - `horizonShader.ts` gains `u_tunnel` (presence, inward travel, shear, glow).
  - The reference hex corridor (`docs/reference/TAI_Wormhole/…/wormholeShader.ts`) is ported as a log-polar mapping of the SAME honeycomb around TAI's anchored horizon. Rings of cells recede toward the photon ring (depth), travel inward (acceleration), shear a little (rotation) and catch light where space falls in, with streak highlights and slightly darker walls toward the ring.
  - The flat lattice crossfades into the corridor and back out. TAI's disc, ring and position never move.
  - Not transplanted: the reference's separate canvas, its director, and the lift/charge/dive choreography.
- **`horizonBus.ts` tunnel controller:**
  - `horizon.tunnel('quick' | 'ask')`, `tunnelHold` (≤ +250 ms in total), `tunnelArrive(id, ok)` (one restrained ring reaction, only for a successful latest run), `tunnelCancel`.
  - A new run replaces the old one; effects never stack.
  - Envelope: open 0–22 %, accelerate, decelerate, close from 62 %. Inward travel is CPU-integrated.
  - During a tunnel the window grows to cover the viewport, so the Surface Field hole follows and the passage owns the screen. The stage taper turns off and the scissor covers everything. All of it returns on settle.
  - Mini: the lattice lights through the existing in-transit path, with the vanishing point at the Mini orb's real position. The orb never flies, flashes or duplicates.
  - Reduced motion: no tunnel. D2 uses a ~120 ms crossfade instead.
  - The canvas wakes for a run and sleeps after.
- **Six live sliders** in TAI's visual panel, after "Speech light ripples" and before "Minimize warp": Tunnel duration (menu) 300–900 ms (500), Tunnel duration (TAI asks) 400–1400 ms (700), Tunnel depth 0–150 % (100), Tunnel acceleration 0–150 % (100), Tunnel rotation 0–150 % (60), Tunnel brightness 0–150 % (80).
  - The durations use a millisecond control.
  - The values are added to `HorizonSettings`, `HORIZON_DEFAULTS`, `TAI_APPEARANCE_LIMITS` and the sanitizer, and mirrored in `scripts/tai-store/appearance.mjs` (the parity test passes).
  - Settings are read per frame: a change mid-run stretches the same run, with no restart or remount.
  - Saved looks from earlier versions load with defaults. Reset horizon covers the new values.
- **"Play tunnel" preview** with "as menu navigation / as TAI-requested". It is visual only (no route change, nothing sent, spent or captured) and is disabled under reduced motion. It works in Full mode, and in Mini mode while TAI is docked in Test Lab.

## Evidence — `gate-d1/index.html` (open it locally: two-up scenario picker, scrub or Play)
Captured in the real LocAI shell and horizon canvas (headless Chromium, SwiftShader GL, TAI quality Low). Playwright's clock was frozen and stepped in 16 ms frames, so each time stamp is exact: 0, 60, 120, 200, 280, 360, 440, 520, 620 and 760 ms.

| Scenario | Context | Kind | Theme | Viewport |
|---|---|---|---|---|
| full-testlab-quick-light | Full TAI, Test Lab | menu (500 ms) | light | 1920×1080 |
| full-to-projects-quick-light | Full TAI, Test Lab → Projects (real top-nav click at 100 ms) | menu | light | 1920×1080 |
| full-to-hub-ask-dark | Full TAI, Test Lab → Hub | TAI-asked (700 ms) | dark | 1920×1080 |
| full-narrow-quick-dark | Full TAI | menu | dark | 1180×780 |
| mini-hub-to-gallery-quick-light | Mini TAI, Hub → Gallery | menu | light | 1920×1080 |
| mini-gallery-to-roundtable-ask-dark | Mini TAI, Gallery → Roundtable | TAI-asked | dark | 1920×1080 |
| mini-narrow-ask-light | Mini TAI, Projects | TAI-asked | light | 1180×780 |
| full-reduced-light | reduced motion: no tunnel | — | light | 1920×1080 |

Strips: `strip-full-testlab-quick-light.png`, `strip-full-to-projects-quick-light.png`, `strip-mini-hub-to-gallery-quick-light.png`.

## Tests
- NEW `tests/mounted-ui/v6853-hex-tunnel.ts`: PASS. Covers: Full owns the viewport, taper off, anchored vanishing point, inward travel that accelerates then decelerates, ends by itself, bounds restored, arrival only after success, settles. Mini lit in transit at its real position. Live slider change mid-run, replace-not-stack, no arrival for a superseded or failed run, hold capped at +250 ms, reduced motion never tunnels. Slider ranges and old saved looks. One canvas and the slider placement.
- `storage-integrity/tai-appearance-store` (parity), `mounted-ui` v6835/v6853/tai-companion/tai-appearance/tai-stabilization/tai-vision-evidence: PASS. `tsc -b` clean. The shader compiled in the browser with no horizon fault.

## Measured limitations and notes for review
- **Pixels are software-GL.** Frame pacing and GPU cost need the owner Mac. Use Play tunnel and the sliders there.
- **Mini corridor cell density:** a small Mini horizon would grow log-polar cells into screen-sized hexes, so the cell count around the corridor is sized from the screen (a third of the shorter side), not only from the horizon.
- **Cross-space navigation (Gallery → Roundtable) shows LocAI's existing provider-change veil** (`runSpaceTransition`, a full-app fade). In the stepped capture the app is blank from about 120 to 520 ms, under the tunnel. That is the existing behaviour, not the tunnel. D2 must coordinate it (the plan forbids app blanking): the tunnel replaces the veil for TAI-routed changes, or the veil is shortened. This is an owner decision point for D2.
- No navigation is wired yet (D2): the "navigation" scenarios click the real top nav during a preview tunnel to show real geometry changing underneath.
