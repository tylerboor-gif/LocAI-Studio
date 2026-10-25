# v6.8.5.4 Gate B — canonical header / owner visual review

**IMPLEMENTED / OWNER VISUAL REVIEW PENDING / NOT RELEASE QUALIFICATION.**

Source `bc1adc2a786de95d7de5ed2363f8fae85f06cbb4`, tree `61a1b035298459c656ebfca6c925ff6b05708d83`. Wake cue `062f9ed` plus stale-epoch/Stop hardening `dd129e3`. Branch `feat/v6.8.5.4-refinement`. Version stays **6.8.5.3**. Existing Gate A natural-conversation behavior is owner accepted; the newly requested acknowledgement is an additional owner-Mac check.

## Outcome and source-derived RCA

TaiStage previously owned the greeting/date and a minute interval above the Event Horizon. TestLabShell already owned one LocalSurfaceHeader publication into StudioPageHeader/BannerSlot. A separate publisher would replace navigation.

LocalSurfaceHeader now accepts a readout sibling while retaining the direct-child PageHeaderNav and the same single publication. TestLabGreeting renders only in the visible banner, alongside the Companion/Tuning tabs, outside their tablist. It starts with the existing local daypart greeting, then cycles the four shared Welcome phrases and the current greeting every seven seconds. Welcome still uses its original 15-second cadence. A single cleaned-up timeout also aligns local date/daypart updates to minute boundaries; hiding the document pauses it, and route-away unmounts it. The dateTime key is local calendar time, correcting the old UTC-slice boundary. No live-region announcements or animation were added.

Stage greeting/date and its clock were removed. The real session status remains in the same first grid row as taui-status; existing geometry and responsive renderer sizing use the released height. No new scale multiplier, negative offset, canvas, remount, composer position, session or financial authority was introduced.

## Visual receipts

[Light Full, 3440×1440](screenshots/light-3440-tai-companion.png) · [Dark Full, 3440×1440](screenshots/dark-3440-tai-companion.png) · [Light Tuning](screenshots/light-3440-tai-tuning.png) · [Dark Tuning](screenshots/dark-3440-tai-tuning.png).

All 12 canonical-header captures cover Companion/Tuning, light/dark and 3440×1440, 1440×1000, 1100×1000. [Metrics](screenshots/metrics.json) report no document overflow and no page errors. These isolated matrix contexts used UTC; the separate browser-smoke images use America/New_York, matching the owner client.

The before/after 3440 samples put the stage top **52.28 CSS px higher**, with the Full composer at the same position. At narrower sizes the header wraps naturally. An initial forced-third-row layout was corrected to let navigation and readout share their row. The final 1100 light sample moves stage/composer upward by about 3 px rather than pushing the composer down. Exact metrics vary with responsive HUD wrapping and theme. Renderer scale settings and central horizontal alignment are preserved; the existing responsive frame gains available height (52 px at the wide comparison), so owner review must assess the resulting perceived size, as well as placement. This is not an exact-pixel or Mac GPU parity claim.

[Browser smoke receipt](browser-smoke/receipt.json) records keyboard activation of Tuning, visible rotation, Full→Mini→Full, one retained Companion element, one greeting, no launcher POST and no page errors in both themes. Its reduced-motion and motion-enabled screenshots are in browser-smoke. Linux SwiftShader can hit the inherited four-second first-frame watchdog and show a still-network fallback; those images remain honest fallback receipts, not evidence of native GPU behavior or a second scene. Use the live-scene matrix images for the stage review. Captured canvas connectivity alone does not prove native GPU continuity; mounted scene/host lifecycle tests provide the deterministic continuity proof.

## Focused checks

- `node scripts/run-suites.mjs --suite mounted-ui v6854-test-lab-header taui-stage.tsx tai-companion.tsx test-lab.tsx tai-rail-rehome v6853-tai-host-lifecycle --no-cache --report-dir /workspace/artifacts/LocAI-v6854/gate-b-final-mounted`: **6/6 PASS, exit 0**, on clean frozen `bc1adc2a786de95d7de5ed2363f8fae85f06cbb4`.
- `node scripts/run-suites.mjs --suite live-session v6854-ambient-continuation tai-ambient v6853-speech-turn-integrity --no-cache --report-dir /workspace/artifacts/LocAI-v6854/gate-b-voice-final`: **3/3 PASS, exit 0**. Executed before the header-only source commit; relevant voice bytes match final source. Both streamed/complete responses cover exact “What's up?”, real playback ordering, no model call for the cue, no duplicate/older-epoch cue, Stop during the cue preventing a queued model call, retained follow-up history and native-origin receipts.
- `npm run build`: version/typecheck/production build **PASS, exit 0** on the final source bytes before commit. Existing dynamic-import chunk warnings remain.
- Native Swift/acoustic execution for the acknowledgement was not run on Linux. Existing owner Gate A pass is preserved; no new hardware acceptance inferred.

The header test mounts the actual canonical StudioPageHeader and publisher, with controlled local noon/midnight and clock advancement. It confirms exact seven-second cadence, all four shared phrases, date rollover, sibling tablist semantics, no TAI subtree remount, tab-switch continuity, visibility pause and route-away/unmount cleanup. The older stage assertion was updated to require the greeting in the header and its absence from the centre; it still asserts real status, composer, settings and lifecycle. Initial fixture failures (Node Event vs DOM Event; Linkedom's dateTime attribute casing) were corrected without changing product behavior. The initial browser harness waited too narrowly for the first phrase after an expensive software screenshot; the final smoke accepts whichever real shared phrase is visible. All original development logs remain external under `/workspace/artifacts/LocAI-v6854`.

## Changed Gate B inventory

```text
src/components/LocalSurfaceHeader.tsx
src/components/TestLabGreeting.tsx
src/components/TestLabShell.tsx
src/components/WelcomeLauncher.tsx
src/components/tai/TaiCompanion.tsx
src/styles/41-v6668.css
src/styles/57-v6831.css
src/styles/58-v6832.css
src/styles/59-v6832-reissue.css
src/utils/welcomeLines.ts
tests/mounted-ui/taui-stage.tsx
tests/mounted-ui/v6854-test-lab-header.tsx
```

## Required checkpoint

**STOP for owner visual review**, as required by the attached [plan](../PLAN.md), Gate B. Review the real canonical header in both views, seven-second cycle/date, Full placement and perceived scale, Full/Mini return, light/dark and narrow desktop. Also listen for the newly requested “What's up?” on a fresh ambient wake; follow-ups should not repeat it.

After acceptance, resume Gate C: continuously reachable composer Stop before removing above-stage Stop; demonstrate slash discovery before removing Destinations; inventory rehearsal diagnostics before retirement. Gate D compact Roundtable context, Gate E representative Hub RCA, Gate F lint inventory and Gate G handoff remain pending. #25/#61/#24/#54 remain closed under the earlier explicit verification authority. #71 stays open for its pending visual/control work; #63 remains open for deferred findings. No merge, version bump, full grid, tag or release.
