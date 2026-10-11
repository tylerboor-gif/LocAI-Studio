# v6.8.3.2 reissue — real-browser visual evidence (TAI)

Captured with Playwright Chromium (headless, ANGLE/SwiftShader WebGL2) against the Vite dev server of this tree.
`browser-harness.py` is the exact harness. Measured element boxes are printed by the harness (no overlaps, no page scroll).

| file | viewport | notes |
|---|---|---|
| `tai-before-1920x1080.png` | 1920×1080 | before: dark oval enclosure, composer pinned left, cramped rail (3D fallback on software GPU) |
| `tai-after-1920x1080-real3d.png` | 1920×1080 | after, real WebGL frame: no enclosure, centred universal composer, HUD upper-right left of Voice & Session |
| `tai-after-1440x900-real3d.png` | 1440×900 | after: HUD reflows into its own centred row (centre column < 900 px); rails readable |

Test-environment instrumentation (not product code): this sandbox has 1 CPU and a software GPU, so TAI's 4 s first-frame
watchdog trips before the first frame. With `SLOWGPU=1` the harness extends ONLY that 4000 ms timer inside the test browser
so real frames can be captured. Owner acceptance on real hardware remains PENDING.

## Mission Control — Independent Batch work in the settings rail
| file | state | measured |
|---|---|---|
| `mc-pinned-batch-open-1440x900.png` | rail pinned, Batch section expanded | rail x ≥ 1128; main area ends 1082 → no overlap with the composer/DAG |
| `mc-unpinned-rest-1440x900.png` | rail unpinned, at rest | rail off-canvas (x = 1440); main area 916 px wide, unobscured |
| `mc-unpinned-revealed-1440x900.png` | unpinned, revealed by real pointer hover | the existing overlay rail (with scrim) temporarily covers the right of the workspace while hovered, then slides away — unchanged rail behaviour for every space |
Collapsed, the section is one row (“Independent Batch work · N eligible models / N in progress”). Harness: `mission-control-harness.py`.
