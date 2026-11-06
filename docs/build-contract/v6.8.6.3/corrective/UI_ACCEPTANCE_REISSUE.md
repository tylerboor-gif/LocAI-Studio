# Stage 3 UI acceptance corrective

**Owner result at `1d980dae53ac98bc78ae1c7e6461419c47f3b8c0`: FAIL / BLOCKED. That candidate is not accepted for owner smoke.** This UI reissue is the later owner-reviewed source carried into Gate H. Version remains 6.8.6.3; final independent qualification is pending. No merge, tag, release or historical full grid.

Branch and draft PR remain `fix/v6.8.6.3-stage3-corrective-sol` / [#95](https://github.com/tylerboor-gif/LocAI-Studio/pull/95). The commit named `restore Test Lab scrolling and arrange TAI boards` is the stable UI checkpoint. Exact final SHA and CI receipt are recorded in the PR and delivery manifest.

## Verified causes

The actual production Test Lab and persistent global `TaiAppHost`, using their real portal bridge and the application's viewport/grid/keep-alive CSS contract, reproduce the failure at **1887 × 712**. The fixture substitutes launcher facts and surrounding navigation content; it does not substitute the TAI workspaces or their controls. No owner accounts, microphone, speaker, providers or devices are accessed.

`TestLabShell` reused `.tl-layout.tl-immersive` / `.tl-stage-host` for both Companion and every settings area. `58-v6832.css` bounds the desktop stage to the available row and declares `.tl-stage-host { overflow:hidden }`. The new workspace wrapper could grow without becoming a scroll owner. Test Lab's outer scroller then saw only the bounded grid row. Wheel input never reached the thousands of pixels clipped inside it. The earlier standalone widget previews did not exercise this boundary; their horizontal-overflow PASS does not establish Test Lab usability.

| Rejected-source scenario | Pane client height | Content height | Real wheel movement |
|---|---:|---:|---:|
| Companion | 473 | 481 | 0 |
| Voice | 473 | 5,289 | 0 |
| Discover capabilities | 473 | 2,345 | 0 |
| Activity (populated fixture) | 473 | 1,576 | 0 |
| Diagnostics | 473 | 2,323 | 0 |
| Native capabilities | 473 | 2,919 | 0 |
| Automations subview | 473 | 1,564 | 0 |

These are browser measurements, not inferred CSS claims. [Rejected-source raw data](ui-acceptance/before-vertical-browser-checks.json) are retained. Existing captures are kept locally outside Git; no gallery is being built. The one hidden-overflow declaration affected all six subspaces; the corrective is scoped to their Test Lab content boundary. Below the old desktop breakpoint, the pane instead grew unbounded and changed scroll owner. The same bounded boundary now applies at all tested widths.

A second reproduced Mini defect survived the earlier animation unit fixture: CSSOM serializes `30.200000000000003px` as `30.2px`. The exact-string placement comparison cancelled a real owner warp even when geometry was unchanged. Browser instrumentation recorded a 560 ms owner animation cancelled and replaced by a 280 ms layout move, with `own:true` and those two identical numeric destinations. The comparison now uses numeric coordinates within 0.01 px; genuine destination changes still retarget. The mounted regression includes serialized fractional coordinates; the browser test observes real `Animation` finish/cancel events during a no-op route remeasurement. This verifies this code defect, not every frame in the owner's original recording.

## Implementation and design disposition

- **One Test Lab scroll boundary:** the immersive content pane is viewport-bounded, vertically scrollable, keyboard-focusable and labelled. Fixed local navigation and the right rail stay outside it. The Companion stage retains a usable minimum height, with its established instrumentation/rail behavior. No application-wide overflow constraints were removed.
- **Actual technical boards:** Customize exposes per-panel Earlier/Later controls and One third/Half/Two thirds/Full widths, previewed live. Save persists each subspace independently; Cancel restores the saved arrangement; Reset restores defaults. Keyed panels retain live widget state. All panels remain available. Widths adapt to a single column where the available canvas is narrow.
- **Voice:** Live Readings first and two-thirds of the desktop board; engines/interruption grouped alongside; a generously sized Voice Studio/delivery column with calibration beside it; acceptance/report below. The header is compact, type and labels are larger, and existing scalar instrumentation, calibration actions and Studio controls remain intact.
- **Automations:** separate permission/delivery health panels and the full-width list/detail/approval work area; readable guided When → Do → Deliver → Review creation. Existing saved argument and governed approval services are reused.
- **Activity:** balanced conversation browser and action workbench; readable history and contextual inspector. The extra history-list vertical scroll traps are removed; transcript dialogs retain their deliberate bounded reading/export surface.
- **Diagnostics:** full-width reliability/evidence, grouped vision preferences/tests and fixtures, then diagnostic tools. Lazy evidence panels remain lazy and open through their existing paths.
- **Native:** full-width grouped Calendar, Vision/capture, Files/language and model/integration workbenches, with readable module cards. Existing consent/readiness/test callbacks remain the source of behavior.
- **Mini:** active rehearsal sessions exercise contextual square Stop reply versus power End session, expanded/collapsed states, retained host, Restore/Move/Close, real warp lifecycle and remote glyph states/rim position. The header and Customize controls are placement obstacles. Wheel input over a floating orb above Test Lab is routed to the pane underneath; pinch/zoom and the expanded composer keep their existing handling.

**Delivered arrangement granularity:** Voice 5 panels; Automations 3; Activity 2; Diagnostics 4; Native 4 groups. The controls arrange those panels/groups; they do not rearrange every field inside a working widget. Companion retains its existing graphics customization and independent overlay/dock. **Deferred:** freeform drag/drop, pixel resizing, widget hiding, nested-widget rearrangement and cross-board moves. Width/spacing presets remain additional presentation controls; they are not described as widget customization.

## Verification and evidence

The committed runners are `scripts/qualification/v6863-ui-scroll.cjs` and `v6863-ui-interactions.cjs`; fixture entry is `scripts/qualification/fixtures/v6863-test-lab-acceptance.html`. They exercise actual production Test Lab, global host/portals, widgets, controller and rehearsal adapter. Each test browser has isolated local storage/IndexedDB and synthetic launcher responses.

- Vertical matrix: six subspaces **plus the Automations subview**, light/dark × **1887 × 712**, **1280 × 720**, **900 × 700**. Real wheel input, Page Down, viewport-bounded pane, every visible enabled control's focus reachability, fixed header, no horizontal overflow/page errors, and no default Mini overlap with navigation. Closed disclosure contents are checked when opened by the interaction suite; the independent fixed Mini is checked in its own viewport, not falsely required to lie inside the content pane.
- Interaction suite: actual calibration slider/discard; panel order/width, persistence, Cancel/Reset; wheel over the floating Mini; guided automation creation/save, contextual Decline and asynchronous Run now completion; retained transcript/export/Escape and retention; lazy native/telemetry diagnostics; native consent on/off through fixture transport. Actual rehearsal playback tests both Mini states, Stop/End, Restore/Move/Close, same host, normal/reduced-motion warp and waiting/responding/idle phone glyph with rim geometry.
- Twelve selected mounted dependency files pass; the updated workspace file adds real arrangement/state-preservation coverage and strengthens the existing warp case. Initial fixture-only number/string style serialization mismatch was corrected without dropping assertions.
- Local typecheck and production build PASS, including the open-Mini state in the built bundle. Exact pushed-SHA CI remains pending at this wrap-up checkpoint. CI is deliberately **UI-only** for this reissue: these dependencies and browser checks, typecheck/build. The prior authority/lifecycle and native build receipts remain historical evidence for unchanged code. No native, authority, paid/provider or historical-grid rerun is implied.

Raw browser JSON/logs are under [ui-acceptance](ui-acceptance/). Already captured screenshots are retained at `/workspace/artifacts/LocAI-v6863-ui-acceptance-captures`; gallery creation/publication was skipped at the owner’s wrap-up request. `*-viewport.png` captures the real bounded viewport. `*-full.png` expands the scrollport **only for capture**, hides the separately tested floating Mini and shows the complete actual panel arrangement at the same width. Scrolling acceptance comes from the preceding real-input checks, not from this capture expansion. Chromium uses the production no-WebGL fallback for repeatable headless geometry; the real DOM animation API still runs. GPU rendering and actual acoustics are not qualified by these images.

Prior standalone browser receipts are retained as historical checks with insufficient applicability to this owner rejection. Earlier exploratory fixture endpoint/status-shape omissions and cold-page load timeouts are not relabelled as production defects. The final fixture follows the actual launcher contracts and waits for DOM/components rather than background polling to become network-idle.

## Owner resmoke — UI first

1. Preserve any local work, fetch/pull the corrective branch without resetting it, and restart the usual LocAI UI. Confirm 6.8.6.3 and the final SHA in PR #95. This delta changes UI only; it does not require a new native helper rebuild beyond the earlier corrective's native changes.
2. At approximately **1887 × 712**, visit all six pills. Wheel/trackpad from the middle of the content, reach the bottom and back; use Tab and Page Down as well. Keep navigation and the right rail available. In What TAI can do, also select **Automations**, open the guided editor and reach every step/footer. Repeat at a narrower window; test with the rail pinned and with your usual rail setting.
3. Inspect Voice's dominant Live Readings and populated real readings; verify engines, interruption, calibration and Studio are usable. In each technical board, Customize → move/resize a panel → Cancel; repeat and Save, reload, then Reset/Save. Existing instrument state must survive layout edits.
4. In Activity, open a retained conversation, open Export and use Escape. Select an action to inspect its origin/approval/result; open retention controls. In Diagnostics, open evidence folds. In Native capabilities, inspect each group and its existing controls. Use disposable test data for any intentional action; no new authority is granted by layout.
5. For a disclosed active-session control check, enable deterministic fixture sessions in Diagnostics, choose **Fixture (diagnostics)** in Companion and start the rehearsal. Send a long line, minimize/switch to Voice while it is replying, and verify square Stop reply leaves the session on; the power button ends it. Check expanded/collapsed Mini, Restore/Move/Close, a settled Move with normal motion, reduced motion, and wheel over the floating orb. Return the fixture setting to your preference afterward. The fixture plays no real audio.
6. With your existing authenticated phone path, inspect the upper-right phone glyph during waiting/responding and its disappearance afterward. Keep the existing private Serve and everyday Shortcut credentials. No revocation or network reconfiguration is required.
7. Record UI acceptance independently. Once the UI is usable, continue only the remaining targeted functional resmokes in [RESMOKE_AND_RESUME.md](RESMOKE_AND_RESUME.md); do not erase prior accepted results or repeat the historical full grid.

**Still open:** owner acoustic barge-in #87, OS-visible Mac banners #88, TAI1 actually heard/MLX contention and final GPU/visual/device acceptance. A4.1 strict Qwen speed remains FAILED; F.6 everyday credential revocation remains DEFERRED. No authority, scheduler, delivery protocol or native Swift system was rewritten by this UI delta. The current candidate is for inspection, not automatically accepted or fully qualified. **See the final Gate H handoff for current status.**


## Wrap-up checkpoint — owner requested push now

Completed locally: **42/42** vertical scenarios; **9/9** interaction scenarios (five workbench flows plus four active Mini cases spanning light/dark, 1887/900 widths, normal/reduced motion); **12/12** selected mounted dependency files, plus **2/2** fresh Mini/dock dependency files after the geometry/wheel changes; typecheck/build PASS. Source inspection confirms authority/lifecycle/native files under `src/utils/tai` and `scripts/tai-*` were not changed by this UI delta. Version remains 6.8.6.3.

Outstanding work, explicitly retained for resume:

1. Observe the new **UI-only GitHub CI** on the pushed checkpoint and investigate any failure. It was configured but not yet observed on the exact final SHA when the owner requested immediate wrap-up. No green CI result is inferred.
2. The last fixture cleanup supplies a healthy disabled Remote-access state instead of a deliberately incomplete fixture response; the 42-case matrix has not been rerun after that fixture-only cleanup. CI will cover its extra Native-panel controls. Actual Remote authority/configuration code was not changed.
3. Complete manual inspection of the remaining full-page captures and the owner's real GPU/theme/layout acceptance. Some complete arrangements were inspected, but the full image-gallery/review pass was stopped at the owner's request. Do not equate the automatic geometry checks with owner aesthetic acceptance.
4. Run the UI-first owner checklist above. The owner has not accepted this new UI candidate. Then continue only unresolved functional/hardware resmokes; #87 acoustic interruption, #88 visible Mac banners, TAI1/MLX and actual device/GPU behavior remain pending; strict Qwen A4.1 FAILED and F.6 deferred remain unchanged.
5. No updated source ZIP or full-history bundle was produced for this UI delta. Earlier `1d980da` downloads are the **rejected UI**, not this checkpoint. Use the pushed branch/PR and the new exact SHA.

The source and receipts were committed and pushed at the UI checkpoint. Gate H later removed the temporary smoke infrastructure; see [final closure](../GATE_H_CLOSURE.md). The screenshot gallery remained skipped. No historical grid, merge, tag or release was run.
