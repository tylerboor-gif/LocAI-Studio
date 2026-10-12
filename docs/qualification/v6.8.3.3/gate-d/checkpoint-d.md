# v6.8.3.3 Checkpoint D — TAI, Decision Lab, Roundtable

Chromium plus SwiftShader WebGL. TAI captures use the v6.8.3.2 first-frame watchdog accommodation (in the test browser only). Screenshots are in `gate-d/shots/`; "before" captures are in `gate-a/shots/`. No paid call; the Grok broker was offline ("Launcher offline"), and that state is shown as-is.

## D1 · #29 Grok paid disclosure in the Voice & Session rail — FIXED, OWNER VISUAL PENDING

Root cause (measured): `.taui-rail` is a grid whose implicit `auto` track grew to the min-content of its widest child, the unbreakable rate-source URL. The result was a 293 px track in a 288 px rail, so every Grok row was clipped on the right.
- `59-v6832-reissue.css`: `.taui-rail { grid-template-columns: minmax(0,1fr) }`; children `min-width:0`; the citation wraps (`overflow-wrap:anywhere`).
- `TaiConversation.tsx`: only the long **rate-source citation** moved into a `Rate source · as of <date>` disclosure.

Everything else stays visible without expanding anything: the rate ($0.08/min), silence and text-input billing, tools OFF, privacy (audio/text sent to xAI), readiness, the cap buttons, the **separate consent checkbox** with cap, rate, base and tools-off, "xAI's invoice is not capped by LocAI", and Start/Stop.

| Viewport | Theme | Rail width | Elements outside rail | Page scroll |
|---|---|---|---|---|
| 1920×1080 | dark / light | 288 | 0 (was 15) | none |
| 1440×900 | dark / light | 288 | 0 | none |

The rail scrolls internally when the disclosure is long, as the contract allows. The smallest text is the existing 10 px readiness tag on the transport button; nothing is below that.

## D2 · #32 Bloom fades interactive cards — FIXED, OWNER VISUAL PENDING

Root cause (measured): the radial `mask-image` was on `.tai-stage-frame`, so its descendants (the hover card `.tai-tip` and the Wake / Bring back / Retry controls) were faded with the visual.
- The **same** closest-side circle now masks only the renderer host (`.tai-host`, which fills the frame via `.tai-slot{inset:0}`) and the fallback net's `svg`. The frame clears `mask-image`, which also removes the superseded `57-v6831` ellipse.
- The card now opens toward the inside of the stage near the right/bottom edges. The host size is captured with the hover event, so there are no ref reads during render and the lint error count is unchanged.
- Unchanged: shader, scene, one WebGL canvas, composer, HUD and bloom.

| Viewport | Theme | Hover card inside stage | Masked ancestors |
|---|---|---|---|
| 1920×1080 | dark / light | yes | none (was `.tai-stage-frame`) |
| 1440×900 | dark / light | yes (was clipped at the frame edge) | none |

## D3 · #25 Decision Lab caret — REPRO NOT ESTABLISHED (no change)

Laya was tested with three seed cases ("Quick question", "Create an image", "Local capability boundary"). All preview as "5 of 8 answerable": closed `<details>`, ▶ marker, content hidden, which is consistent. The owner's case ("Explain a common concept in two sentences") comes from their own retained telemetry, which is absent here. Per the contract there is no speculative change. Owner action: screenshot the case together with its DOM `open` state.

## D4 · #24 Roundtable density / stale chip — REPRO NOT ESTABLISHED (no change)

A fresh environment has no Roundtable and no owner data (`d-roundtable-1440.png`). No finance or estimate semantics were touched.

Out-of-scope observations, recorded but not fixed:
- At 1440 px the global top bar overlaps itself: "+ Ticket" sits over "Roundtable", and the per-provider spend pill overflows upward.
- The Roundtable empty state reads "up to 0 models" when no provider is connected.

## Tests executed

| File | Result |
|---|---|
| `tests/mounted-ui/tai-rail-legibility.tsx` (new): terms visible without expanding; cap change clears consent; 5 min = $0.40 base; zero network; source-static mask/rail scope | PASS 2/2 |
| `tests/mounted-ui/taui-stage.tsx`, `tai-composer.tsx`, `tai-companion*` | PASS |

Not implemented, by contract: #30 mic-red, #31 speaking visualizer, #18, #33.
