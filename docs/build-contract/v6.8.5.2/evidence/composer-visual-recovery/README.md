# Composer Void visual acceptance recovery — October 22, 2026

**Gate E corrective engineering / OWNER VISUAL ACCEPTANCE PENDING / NOT INDEPENDENTLY QUALIFIED / NOT RELEASED.**

This supersedes the current disposition of the earlier “Gate E complete” checkpoint. The owner did **not** accept its appearance. Earlier sources, reports, receipts, failed diagnostics and screenshots remain historical and unchanged.

## Authority and source

- [Exact owner authorization](../../OWNER_COMPOSER_VOID_VISUAL_RECOVERY_2026_10_22.md). Only Chunk I is active. Chunk II is Luna's future assignment after owner visual acceptance.
- Branch: `fix/v6.8.5.2-e1-owner-corrections`.
- Product/test source: `80d6da717fc70f8084eb1d24a10b16806e078bc2`; Git tree `24b71f3d1958d86877e736073cfafaeaa6c67977`.
- Previous product `95ba22fd9e90abeb8f153c816d1394e52393c76b`; previous delivery `edd42cdbc6ced3955c98bacaded23b4a493a3e72` preserved in ancestry.
- Non-documentation fingerprint: `1b318414bbb2dcc69863865d8b71947ac3e07c70ef18a4ea10bee7107c239dfe`, 1,248 entries. [Identity](source-identity.json), [file fingerprints](SOURCE_SHA256SUMS).
- Application, package and lockfile intentionally remain **6.8.5.1**. Target is v6.8.5.2; the owner explicitly assigns its mechanical version bump to Luna's Gate F. This is not the final version-bumped qualification candidate.
- `main` remains qualified predecessor `369e2685ccb26a1496aad0306d8410f8ff8d94cd`. No integration or release operations.

## Verified source RCA and bounded corrections

| Cause | Exact files | Correction |
| --- | --- | --- |
| Status was a sibling of the toolbar, with a separate fixed 34px row and an empty `details/summary`. | `src/components/LabComposer.tsx`, `src/styles/71-v6852-void.css` | Status is now a direct child of the same horizontal footer as the buttons. Normal `role=status` text, no disclosure caret, no passive overlay, no reserved action slot. Eligible primary action is a real compact button with its existing accessible name and handler. |
| 740px shell and stacked footer produced the wrong proportions. | Same files; `src/pages/TestLab.tsx`, presentation labels in `src/components/tai/TaiConversation.tsx` | Roomy Full target 840px bounded by the center stage; 106px empty height. Mini 440×96px. Human-readable compact status, fixed voice width, smaller labels at constrained widths, deliberate horizontal overflow only at very narrow widths. Existing diagnostics retain complete transport reasons. Editor grows to 148px, then scrolls internally. |
| Broad 44px/22px envelope and attenuation spread/hid the effect. | `src/surface/voidField.ts`, `voidLattice.ts`, `renderer.canvas.ts`, `renderer.webgl.ts`, `field.glsl.ts` | 22px/16px defaults, capped at 24px/18px and additionally limited by actual cell spacing. At normal 34px spacing the band is 22px: less than one adjacent row. Actual lattice points pinch inward with rapid falloff; entering lines fade over 3px. Neutral/cool highlights follow the bent segments. Cached Lit bitmap remains bounded; Living uses the same existing shader/pass. |
| **Additional compositing cause verified in the browser:** the existing Event Horizon's large CSS mask suppresses the Surface Field behind the Full composer. A successful local geometry calculation therefore did not guarantee visible bent cells. | `src/surface/SurfaceField.tsx`, `voidLattice.ts`, `src/styles/60-v6835-horizon.css`, `71-v6852-void.css` | A layout-driven pair of vector **alpha masks**, not another renderer, hands only the rounded composer strip back to the existing Surface Field. The existing Horizon yields only there. Its original gradient is byte-identical after factoring into a CSS variable. Masks are removed on release/static mode/unmount. No new lattice, canvas, context, scene, shader program, RAF loop or authority. |
| The old Lit patch replaced a rectangular area of the ordinary lattice, including regions outside the actual rounded band. | `src/surface/renderer.canvas.ts` | Complementary rounded clipping preserves the original tiled draw beyond the strip, including the cache rectangle's corners. Cached geometry/light is rebuilt on layout/palette changes; pointer lighting reuses it and idle Lit does not repaint. |
| Mini's transparent sibling button intercepted pointer input intended for `taiScene`'s host. | `src/components/tai/TaiCompanion.tsx`, `71-v6852-void.css` | The native summon button now **contains** the one existing host. Original events reach the scene, then bubble to deliberate summon; no synthetic replay or second scene. Hover cannot summon. Cumulative movement ≥5px or cancellation suppresses summon, including a drag returning to its origin. Native Enter/Space, shortcut, Escape and focus return remain. The existing arrow-key rotation listener follows the focused Mini button; it is not replayed or duplicated. |

The scene implementation `src/components/tai/taiScene.ts`, package/lockfile, financial authority and provider/session/consent implementations are unchanged. [Scope/gradient preservation](scope-preservation.json). The experiment track remains 250px at the owner viewport; existing lower positioning, stage padding and Event Horizon sizing are retained.

## Engineering checks

Focused, uncached permanent-runner selection only: `tai-void-composer`, `tai-model-cards`, `tai-composer`, `tai-stabilization`, `tai-companion`, `v6835-horizon-lifecycle` in mounted-ui. Aperture checkpoint `ac94759`, per-file logs, timing and exit code are retained in `targeted-frozen/` and `targeted-frozen.console.log`. **6 executed / 6 PASS / 0 FAIL, reused, skipped, unknown or not run; exit 0.** The final keyboard-only follow-up is independently rerun against `80d6da717fc70f8084eb1d24a10b16806e078bc2` in `targeted-delivery/`: **2 executed / 2 PASS / zero other dispositions, exit 0**. Those two files replace their earlier results only for the final-source recommendation; original receipts remain unchanged. This is not a release grid.

The runner's original engineering receipt marks the checkout `dirty:true` because new **documentation/harness files were still untracked**. Tracked application/tests/package/lockfile matched the source commit; `frozen-source-clean.log`, `frozen-test-source.txt` and source fingerprints preserve this distinction. No receipt was sanitized. Final delivery cleanliness is verified after documentation commit.

Final forced typecheck (`typecheck-keyboard-corrected.log`) and production build (`build-keyboard-corrected.log`) passed, exit 0. An earlier keyboard-listener union-type compile error is preserved; explicitly typing the target as `HTMLElement` corrects its listener overload without a runtime change. Build's version verifier reports 6.8.5.1 consistently, as required at this Gate E hold. Existing chunk-size/dynamic-import warnings remain; no lint or final qualification PASS is claimed. Normal `npm ci` restored the expired `/tmp` dependency directory using the unchanged lockfile, normal native scripts and TLS verification. No dependency or persistent cloud configuration changes.

Browser receipts and screenshots below are engineering evidence from isolated Linux Chromium profiles with loopback launcher/voice fixtures. They are **not** owner-Mac GPU, native voice, inference, billing or provider-live acceptance. Scripts block external requests and start no session. The unsent destination page attempts existing Google Fonts and Grok builder assets; both are blocked and explicitly recorded, not provider API calls.

## Visual evidence

Default-layout captures and the live-pointer supplement are source-specific to `ac94759`; final source `80d6da717fc70f8084eb1d24a10b16806e078bc2` changes only the existing arrow-listener target. The two-source diff is preserved in `keyboard-followup.diff`. The arrow/Enter/Space browser probe passed on that follow-up working tree before commit; the final added `HTMLElement` annotation is erased by TypeScript. Primary captures use browser default 100% zoom, DPR 1, Lit, 3440×1440, both themes. Supplementary desktop captures use 1720×1000. These are genuine application screenshots, not recreated reference art. Close-ups are direct screenshot crops at native pixel scale.

- [Full light — owner viewport](browser-delivery/full-light-lee-3440.png) · [dark](browser-delivery/full-dark-lee-3440.png).
- [Mini light — owner viewport](browser-delivery/mini-light-3440.png) · [dark](browser-delivery/mini-dark-3440.png).
- [Full light detail](browser-delivery/full-light-lee-3440-detail.png) · [dark detail](browser-delivery/full-dark-lee-3440-detail.png).
- [Mini light detail](browser-delivery/mini-light-3440-detail.png) · [dark detail](browser-delivery/mini-dark-3440-detail.png).
- `browser-delivery/measurements.json`: footer rectangles, stable model/readiness/discovery states, 42/300/1000-character prompts, Full/Mini shared draft, deliberate menu Escape, actual keyboard focus, responsive widths and reduced motion.
- `browser-live-delivery/`: mandatory **real live scene** supplement in both themes. The existing public Low quality option is chosen solely in these software-WebGL test profiles. Any existing Retry visualization use is recorded. Original scene methods run; the harness observes real node highlights, arcs, ripple/pulse changes and pointer targets without forwarding/replaying input. It also checks drag refusal, live Horizon stability, the existing Living shader, one Surface Field and truthful unsent destination navigation.

The default-quality owner-size profile can enter the existing still-network fallback on software WebGL. It is not counted as live hover/click evidence; that claim requires the separate live supplement. No watchdog, GPU budget, accepted TAI rendering or fallback was altered to obtain a screenshot.

### Reference-image provenance

[Approved composer-only reference document](../composer-void/APPROVED_VISUAL_REFERENCE.md) was retrieved from the owner's evidence branch; Git blob `8fbf2c96488d2619ed30dcb84df28ae775433ee4`. Its original approved PNG has expected SHA-256 `37d082d48e2ed158042131f28866dcca0448af8fa0faac9feb2d3e2f12ef2a97`.

**Exact original PNG bytes were not available.** The GitHub directory contained only the reference Markdown, which explicitly says the PNG transfer is incomplete. The inline conversation image is resized; its displayed appearance was used as design guidance, without inventing or committing a replacement and without claiming original-byte verification or image parity. Its illustrative TAI/stage/rails were not imported into the app.

### Development evidence and limits

Earlier captures and unsuccessful harness executions remain in the external complete archive. They include sampling an unfinished entrance animation, a diagnostic that used button semantics for a quality control that is correctly a radio, software first-frame fallback, a pointer-blocked Retry visualization button in software fallback, and an overly broad harness rule that treated two blocked static assets as provider requests. Final checks wait for actual animation completion, use the real radio, require a live scene for VFX claims and explicitly classify only those two asset paths. These are preserved development records, not substituted qualification results.

The historical strict full-page raw-pixel diagnostic remains unresolved and is **not** relabeled PASS. Current bounded geometry/mask/cache proofs and normal screenshots do not establish perceptual owner acceptance. The observed software-fallback Retry pointer collision with the existing empty `.tai-streamer` is not fixed in this composer-only pass; keyboard focus + Enter activates Retry and was used in the focused keyboard probe. No pointer-retry PASS is claimed. Phone-scale global navigation constraints and owner-Mac performance remain outside this composer-only correction.

## Owner-Mac visual smoke

From your repository, use an isolated checkout to preserve existing local work:

```bash
git fetch origin
git worktree add ../LocAI-v6852-composer-smoke origin/fix/v6.8.5.2-e1-owner-corrections
cd ../LocAI-v6852-composer-smoke
npm ci
npm run dev:local
```

Open the local URL printed by the existing launcher, then Test Lab → TAI Companion. The UI version still reads 6.8.5.1 until Luna's authorized Gate F.

1. Select Lit. At 3440×1440, inspect light/dark Full and Mini **in the whole stage**: a black opening below the page, restrained lip and only the nearest row pulled inward. TAI should remain dominant.
2. Resize the window. Confirm one footer, compact labels at narrow sizes, readable status, no extra status row/caret/phantom action. Type a long prompt without submitting: editor scrolls, TAI geometry stays fixed.
3. Change the selected model, Check Readiness and discover a voice. Rectangles stay stable; the real human voice label and truthful status update. Do not start a paid session.
4. Minimize. Hover should react visually **without** opening. Click should react **and** open Mini. Drag should rotate without opening. Check Enter/Space, Ctrl+Shift+Space and Escape/focus return.
5. Confirm the exact draft survives Full ↔ Mini. Inspect a destination/slash plan; any destination action prepares an unsent draft. Sending/generating remains a separate deliberate action.

## Complete remaining Gate F inventory — Luna, only after owner acceptance

1. Obtain explicit visual acceptance/redirection of this correction. Carry prior accepted A–D/native results and all owner-deferred checks forward without inventing new Mac/provider passes.
2. Mechanical v6.8.5.2 package/lockfile/source-version update through the existing version authority. Accurate release notes, current build/resume/issue-status records and final engineering handoff.
3. Reconcile the existing 17 permanent suites, manifest and all original/new claims, including this corrected footer, geometry and Mini input evidence. Preserve historical documents, financial records, outcomes and source-specific test provenance.
4. Freeze a new exact candidate SHA/tree/non-documentation fingerprint and verify a clean isolated checkout. This Gate E source is **not** the future version-bumped qualified source.
5. With separate owner authorization, use the **existing bounded parallel runner** for one uncached independent qualification campaign. Preserve every per-file result, source identity, log, timing, exit code and checksum. No skipped/reused/unknown files counted as PASS; no paid provider calls.
6. On failure, stop scheduling new tests and report to owner/planner. No independent application/test repairs. After separately authorized correction, rerun failed/affected files and resume outstanding coverage; do not restart completed unaffected coverage.
7. Archive/checksum the independent evidence, reconcile release notes/claims and outstanding owner-native limitations, then return disposition to the owner. No main promotion, tag or official RELEASE without separate explicit signoff.

**Stop for owner visual acceptance. Gate F has not started.**

[Complete external archive identity](ARCHIVE.json) · [committed evidence checksums](SHA256SUMS). Prior qualification/evidence directories and prior external archives are retained unchanged.
