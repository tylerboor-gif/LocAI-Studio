# v6.8.5.3 Gate D2 — Hex Tunnel navigation, D1 findings, owner notes

Owner review of D1 (2026-10-23): Finding 1 (tunnel fidelity) and Finding 2 (delayed Mini reaction). Decision: **the tunnel replaces the fade.** Notes: hexes fall inward around Mini TAI; Mini may rest at the bottom of the left navigation sidebar.

## Finding 1 — the corridor, rebuilt in the same horizon renderer (one canvas, one GL context)
D1 mapped the honeycomb to **log-polar** space. That mapping is conformal: every cell keeps its shape and just scales with radius. It read as an enlarged, stretched honeycomb, and the random column "streaks" added radial wedges. The rebuild in `horizonShader.ts` + `horizonBus.ts`:
- **Real perspective.** The honeycomb is rolled into a cylinder whose far end is TAI's photon ring, viewed down its axis.
  - A wall cell at depth *d* lands at screen radius ∝ 1/*d*. Cells keep a constant count around the passage, foreshorten toward TAI and stretch as they pass the viewer.
  - Tunnel depth sets the perspective exponent: 0 is flat (log-polar), 100 % is full perspective, 150 % is stronger.
- **Cell scaling.** Cells are isotropic at r0 = 0.42 × the shorter viewport side (at least 0.4 × the reach), sized from LocAI's own `--sf-cell` × 1.35.
  - Far cells crush into a soft glow, never moiré. Lines are about 1 px at every depth.
  - Mini's tiny horizon no longer grows screen-sized hexes.
- **Depth and light.**
  - Walls are shaded per cell: a key light from the upper left, edge occlusion so cells read as tiles, and depth fog toward TAI.
  - Lines are crispest at mid depth and quiet as they rush past.
  - A few cells carry light (the brightness slider), and light gathers where the corridor meets the ring.
  - The radial streaks are gone.
- **Entry and exit continuity (it begins and ends on the flat lattice).**
  - The **mouth opens from the photon ring outward** over the first 40 %; the flat honeycomb outside it is drawn toward it.
  - The **destination emerges from the ring outward** from 56 % until it covers the screen. Its edge is a soft glow, not a drawn circle.
  - Lens and line style follow the *resting* window (`u_win0`), so growing the window for the passage changes no resting pixel. The stage taper stays on for the same reason; the corridor itself ignores it.
- **Motion.** Forward travel (cells stream toward the viewer). Total travel is the same at any duration.
  - Acceleration sets how late and how hard it peaks: peak (8 + 10 × acceleration) rows/s on a `t^(1+2a)` ramp, then ease.
  - Rotation is a depth-weighted helix that peaks mid-run.
- **Sliders now change the shape, not just speed:**
  - depth sets the perspective exponent and fog;
  - acceleration sets the speed curve;
  - rotation sets the helix;
  - brightness sets lines, lit cells, accretion and rims.
  - Evidence: `slider-depth0-glow150` and `slider-depth150-shear150`. They are read per frame, so a change applies mid-run.
- **Stable core.** TAI's disc and photon ring are drawn after the corridor at the same position and scale. In Mini, the horizon draws only the passage; the orb keeps its own ring and core, and there is no second disc.

## Finding 2 — the delayed bright/pink Mini reaction: measured root cause
Instrumented with timestamps around the click, the mode change, `Element.animate`, `horizon.trackTransition`, `horizon.publish/tunnel` and `--tai-horizon-alpha` (stepped clock, real Test Lab, dark and light):
- Leaving Test Lab (`autoDocked`) changes Full → Mini **without a FLIP**. `prevRect` is only captured by Minimize/Restore, so no host animation and no `trackTransition` ran (log: only `tai-hz-dock-ring` 320 ms and the dock canvas breath).
- The horizon's anchor jumped to the dock, but its presence (`sim.on`) faded out at the slow 2.6/s rate. So **the full horizon (lens, V2-style lattice, depth disc and photon ring) re-centred on the Mini dock and faded for about 1.5 s.**
  - Measured: `--tai-horizon-alpha` 0.94 at the click, 0.38 at 350 ms, 0.12 at 800 ms, 0.009 at 1.8 s.
  - The ring takes `ringTint`, which is near pink-white with the microphone on. Its window edge read as a boundary.
- It was not the Hex Tunnel, not the 170/430 ms veil, and not the FLIP.

Fix (`horizonBus.ts`):
- In Mini, the horizon's own disc, ring and lens exist only while a **real FLIP** flies the orb (`miniHold`), easing off about 250 ms after it lands.
- A Mini mode change without a FLIP fades the remaining flat lattice at 12/s. Measured after: alpha 0.50 at 50 ms, gone by 520 ms, with no disc or ring at the dock.
- Minimize/Restore keeps its FLIP and warp unchanged, as a separate interaction. Navigation now shows the intended transit: the passage converging on the Mini's real position.

Evidence: `finding2-testlab-to-missioncontrol-light`.

## D2 — integration (owner decision: the tunnel replaces the fade)
- **Veil retired** (`App.tsx`). `runSpaceTransition` used to blank the whole app with an opaque `.space-veil` for about 430 ms and commit the route at 170 ms. It now **commits immediately**; the route event fires in the same task as the click (measured: 0 ms).
  - The persistent TAI host opens the tunnel for every committed route change.
  - Without a tunnel (TAI closed, reduced motion, horizon off, or graphics lost: `horizon.passageAvailable`, via the shell-safe `hostBridge.taiPassageAvailable`), a **~120 ms workspace crossfade** (opacity 0.55 → 1) stands in. Nothing blanks.
- **Navigation is never delayed.** The tunnel starts *after* the commit (`TaiAppHost` route effect). A navigation that never commits plays nothing and claims nothing.
  - If the destination is still an empty lazy mount at 60 % of the run, the passage holds once, at most +250 ms (`tunnelHold`), then shows it as it is.
  - Rapid navigation replaces the run (one run, no stacking, no doubled timers). The **arrival reaction** (one ring bump) lands as the destination emerges, at the end of a committed run.
- **Workspace reveal without screenshots or extra GL.** During a run, `.main-content` gets a bounded radial `mask-image` from the horizon's own geometry:
  - it is fully shown inside TAI's disc and the emerging destination;
  - it is dimmed to 14 % where the passage is open;
  - it is restored on settle.
  - The top bar and sidebar stay stable. Pointer input, focus, scroll and form controls are untouched (mask only, never deformed).
- **Sources.** Manual navigation (top nav, sidebar, any shell route change) plays the **quick** run (500 ms). TAI-requested navigation plays the **ask** run (700 ms):
  - a Universal Composer destination (`/projects`), through `navigateAsked`;
  - a clear conversational request ("take me to Projects", "TAI, open the gallery", "go to roundtable please"), via `utils/tai/navIntent.ts`.
- **Conversational requests are routed by the host, never the model.**
  - `withNavigation` wraps every local responder (qwen-text, qwen-local, apple-intelligence, qwen-apple).
  - The sentence is a host sentence, said only **after** the route commits: "Here's Projects." Otherwise "You're already in …" or "I couldn't open … You're still where you were."
  - A navigation verb with no known destination asks "Which destination?". Questions and quoted text are not requests.
  - The route authority stays App's `routeLabCommand` / `navigateLabPlan`. Paid realtime sessions (Grok, Gemini Live) answer from their own model and do not navigate in this build.
- **GPU failure or context loss.** `horizonCanvas` reports `setDrawable(false)`; a running passage ends at once and later navigations use the crossfade.

## Owner notes
- **Hexes fall inward around the resting Mini.** The void system gained a second channel (`voidField.ts` `orb`), and both shaders sample both openings through the shared `voidSample2`:
  - the same envelope and code as the composer's void;
  - Lit's Canvas2D caches one bounded patch per opening.
  - `useTaiDock` claims a circle at Mini's photon ring where he settles: after a placement warp lands, never mid-flight; released when he leaves the dock.
- **Mini at the bottom of the left sidebar.** For an owner-chosen spot (Move), the sidebar is hard only down to its last tab (+12 px), so Mini may rest in the empty space below it and never over a tab. A scrolling sidebar stays fully hard. Automatic placement still treats the whole sidebar as hard and prefers the open field, where the falling-inward hexes are visible. The two notes did not conflict.

## Evidence — `gate-d2/index.html` (open locally; scrub or play each scenario)
Real LocAI shell, headless Chromium with SwiftShader GL, TAI quality Low. Playwright's clock is frozen and stepped in 16 ms frames; captures every 33 ms unless noted. Videos are `gate-d2/*.mp4` at 30 fps from the same frames.

| Scenario | What it shows |
|---|---|
| full-testlab-to-projects-dark | Full TAI in Test Lab → Projects (top nav). TAI docks; the passage converges on the Mini |
| mini-hub-to-gallery-light | Mini, Hub → Gallery (manual) |
| mini-gallery-to-roundtable-dark | Mini, Gallery → Roundtable: the **cross-space** change that used to blank under the veil |
| ask-say-testlab-to-compare-dark | "TAI, take me to Compare" through the host navigator (the path local responders use). Ask timing; TAI's sentence logged after the commit |
| reduced-gallery-to-roundtable-light | Reduced motion: no tunnel; the 120 ms crossfade |
| finding2-testlab-to-missioncontrol-light | Finding 2 after the fix: leaving Test Lab, no delayed second arrival at the dock |
| slider-depth0-glow150 / slider-depth150-shear150 | The sliders change the shape |
| full-narrow-hub-ask-light | Narrow viewport, ask timing (preview) |

Measured (stepped clock): the route commit and the route event happen in the click's task (0 ms). Tunnel active 0 → ~512 ms (quick) and ~710 ms (ask). The passage mask is on from the first drawn frame and off at the end.

## Tests
- NEW `mounted-ui/v6853-d2-navigation.tsx`: PASS. It mounts the real TaiAppHost with an App-like route authority and covers:
  - a manual commit opens the quick passage; arrival at the end only;
  - a conversational request: TAI says "Here's Gallery." only after the route committed, with the ask passage;
  - "already there" changes nothing; a refused navigation plays nothing and claims nothing;
  - rapid navigation replaces; reduced motion and context loss give no tunnel;
  - grammar positives and negatives; the model is never called for a navigation turn;
  - static: the veil is gone, the commit is immediate, the 120 ms crossfade exists, every local responder is wrapped, both shaders sample the orb void.
- `v6853-hex-tunnel` updated: perspective corridor, mouth and exit continuity, resting-window style. `v6853-dock-placement` adds the sidebar owner spot. `tai-void-composer` and `v6853-composer-fidelity` follow the shared `voidUniforms` packing. `tai-companion` allows the dock's pure `voidField` import.
- Focused runs: `mounted-ui` (all 33 `tai-*`, `v6835*`, `v684*`, `v6853*` files) PASS. `live-session` (tai-ambient, acceptance-loop-b, qwen-vision, senses, v6853-direct-look, v6853-personality) PASS. `storage-integrity` (tai-appearance-store, governor-evidence-integrity) PASS. `tsc -b` clean. Both shaders compile in Chromium.

## Limits and owner checks
- Pixels are software GL. Frame pacing and GPU cost of the corridor and the workspace mask need the owner Mac.
- In this environment the Universal Composer's Enter needs Project/Roundtable names from the launcher, so the composer path is covered by the mounted test (`navigateAsked`), not a browser capture.
- **Owner-Mac smoke:**
  1. Top-nav Gallery → Roundtable: no blank, the tunnel plays.
  2. Leave Test Lab: no delayed pink/bright reaction at the dock.
  3. With a local session: say "take me to Projects". TAI answers after Projects is showing.
  4. Tune the sliders with Play tunnel.
  5. Move Mini to the sidebar bottom.
  6. Check that the hexes fall into Mini's ring on an open page (Projects, Gallery).
