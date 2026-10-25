# Gate B owner refinement — stage centerline, raised visualization, legible Mini

**Implemented / focused builder checks PASS / new owner visual review pending.** The owner accepted Gate C in this turn and explicitly directed completion of the remaining builder work, stopping before the grid or final qualification. This refinement supersedes the earlier whole-header-row alignment instruction; the **15-second** rotation remains authoritative.

The greeting and localized date form one compact two-line centered group. Its container is positioned from an inert layout anchor in the existing stage host. The real Full stage and this anchor share the same responsive grid columns, gaps and padding, including contextual rail and narrow breakpoints. The anchor remains available on Tuning while the one Companion is hidden. No second publisher, header, renderer or navigation movement. The canonical `.studio-pagehead-row`, title and Companion/Tuning tabs remain. One cleaned-up header-local observer measures row/nav/anchor; existing row gaps absorb the extra readout line so the composer origin stays steady.

Only the Full visualization frame moves, by **3% of its own height**. Its width/height and orb/ring proportions remain identical. The stage-plus-composer container and Universal Composer rules are unchanged. Mini's existing Restore/Move/Close controls are visible at 88% opacity at rest, with 94% theme-surface backgrounds and full opacity on hover/focus. Actions, targets, Full/Mini transitions and session authority are unchanged.

## Reproduced reduced-motion correction

Browser screenshots exposed a stale painted ring: `horizon.anchor()` was current but `--tai-hx` still reflected the old position. A settled reduced-motion frame returned before drawing even after geometry invalidation. The canvas now remembers a pending draw on the existing bus subscription, repaints once, then stays still. No shader, state profile, phase integrator, capture or spending changes. The real canvas lifecycle regression verifies one repaint at the new center and no further animation until another invalidation. Existing lifecycle and phase-continuity tests PASS.

## Actual review screenshots and measured geometry

[3440×1440 light](screenshots/light-3440-tai-companion.png) · [3440×1440 dark](screenshots/dark-3440-tai-companion.png) · [Mini light](screenshots/light-mini.png) · [Mini dark](screenshots/dark-mini.png).

Also captured Companion and Tuning at **1440×1000, 1100×1000 and 800×1000**, both themes. All 16 header/tab/width combinations have **0 CSS-pixel** center error against the shared stage anchor, with no document overflow. All eight Full captures also assert agreement with both the real live horizon anchor and the actually painted ring. Every capture has zero page errors.

| Width | Full frame center moves up | Composer top change | Frame width/height change |
|---|---:|---:|---:|
| 3440 | 30.882 px | 0 px | 0 / 0 px |
| 1440 | 16.147 px | 0 px | 0 / 0 px |
| 1100 | 17.400 px | 0 px | 0 / 0 px |
| 800 | 17.400 px | 0 px | 0 / 0 px |

Both themes produce the same deltas. [Full rectangles and comparison](evidence/comparison.json). The same-page comparison temporarily disables only the new frame lift and restores the old single-line header flow through a test stylesheet, then removes it; the real renderer, session, composer and frame dimensions are held constant. The harness explicitly invalidates the ring after those test-only CSS overrides. Date is held at October 25, 08:00 America/New_York for a stable comparison; the rotating clock's behavior is separately tested.

These are actual application screenshots with Chromium software WebGL, **Low quality selected through the existing UI** and reduced motion. No product default was changed. Earlier attempts hit the inherited four-second first-frame watchdog or used a wrong control role; the corrected harness waits for actual rendering and uses the existing Retry when necessary. They do not establish Mac GPU/audio acceptance. No native microphone or model was started; launcher calls are stubbed and external requests blocked.

Focused checks: `v6835-horizon-lifecycle`, `v6853-horizon-phase-continuity`, `v6854-test-lab-header`, and `v6854-composer-safety` PASS in the integrated focused mounted selection (8/8 files, exit 0). No complete grid or independent qualification.

Changed files: TestLabGreeting.tsx, TestLabShell.tsx, 41-v6668.css, 62-v684-tai-context.css, horizon/horizonCanvas.ts and the existing v6835-horizon-lifecycle.tsx regression. #71 stays open for review of this newest presentation amendment. Continue D/E/F/G as requested; stop before the grid/final qualification.
