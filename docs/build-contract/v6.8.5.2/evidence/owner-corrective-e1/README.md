# v6.8.5.2 corrective E1 — owner visual review checkpoint

**ENGINEERING CHECKPOINT / OWNER VISUAL ACCEPTANCE PENDING / NOT INDEPENDENTLY QUALIFIED / NOT RELEASED.**

Branch: `fix/v6.8.5.2-e1-owner-corrections`. Corrective product/test source: `9eb449397b53b9f6c4f36bfcd6053d303bb8bbad`, tree `09e8dd63a2c72f67a68cf88348918182001cff30`. Descends from exact Opus checkpoint `41d5ad8379d17c76444c8b0107b07d4116a1f603`, itself descended from qualified v6.8.5.1 `369e2685ccb26a1496aad0306d8410f8ff8d94cd`. Opus's branch and all original A–E1 evidence are preserved.

The [owner continuation](../../OWNER_CORRECTIVE_CONTINUATION_2026_10_20.md), §9, requires **“STOP for owner visual acceptance.”** Remaining E2/E3 and Gate F, including the application/version/manifest/release-notes bump to 6.8.5.2, await that approval. Package/source version is deliberately still the consistent 6.8.5.1 checkpoint version. This is not the final version-bumped candidate or a Luna qualification handoff.

## Source-supported causes and corrections

| Observed gap | Source cause | Bounded correction |
|---|---|---|
| No Lit honeycomb deformation | `tier.ts` selects Canvas2D for Lit; `renderer.canvas.ts` tiled the undeformed lattice; `SurfaceField.tsx` reported only Living/WebGL as capable. | `voidLattice.ts` uses the existing rounded-rectangle signed distance, 96 px band, 18 px push and squared smoothstep falloff. Subdivided original lattice edges move inward, with displacement and slope reaching zero at the perimeter. Canvas caches the affected local bitmap on layout/palette changes. The tiled pattern is excluded from that patch before replacement, so original lines are not painted underneath it. |
| Need to preserve Lit efficiency | Re-stroking the entire lattice per frame would defeat the fallback renderer. | Rest of field stays tiled; pointer lighting reuses the local cache. Idle frames return without painting. Allocation guard: 4,096 candidate hexes and 2,000,000 backing pixels; failure reports static. No second full-screen renderer/context, per-pixel JS warp, or new animation loop. Living shader and tier/GPU/reduced-motion/watchdog authority are unchanged. |
| Composer lacks real voice/readiness controls | `LabComposer` quick row only knew its name-refresh callback. Voice preferences/discovery and `probe(mode)` already belong to `TestLab`. | Host passes a control slot to the same full/Mini composer. Reuses the existing `VoicePill`, roster, persisted preferences and probe. Active session transport wins over a selected next-session card. Choices apply to the next session; opening does not connect/reconnect. Readiness has real state/reasons and no start/consent mutation. Destination-name refresh remains in command help and the non-quick composer. |
| Long drafts shrink/reposition TAI | Growing conversation row participates in the same grid as the flexible stage. | Composer is anchored at the lower stage edge outside that grid's sizing inputs. Editor grows to 148 px, then scrolls. Stage stacking context keeps image controls behind the editor. Desktop graphics rail becomes slightly narrower, giving the composer more width. Draft/parser/send/consent paths are unchanged. |
| Weak edge depth | Original neutral rim had very low alpha with a broad outer shadow. | Restrained neutral upper lip, cut edge and recess; no provider tint, glass or bloom. Interior remains `#000` in both themes. |
| Crushed model facts | `.taui-model-truth` used two narrow columns. | Grouped definition entries: title/status, value, description; one column and readable spacing. Capability values/meaning are unchanged. |

Lit reports `data-void-deform="geometry"` (cached paths), Living `live`, Calm/reduced-motion/GPU-busy `static`. The original neural renderer, horizon, model configuration contracts, session/consent controller, financial authority, package and lockfile are byte-identical to Opus. Historical `docs/qualification/` and `artifacts/` have no changes.

## Focused engineering evidence

- Final selected run: **4 files executed / 4 PASS / 0 failed, reused, skipped, unknown or not run**: `tai-composer`, `tai-model-cards`, `tai-stabilization`, `tai-void-composer`. [Original receipt](receipts/targeted-final/summary.json), [console](receipts/targeted-final.console.log). New geometry/cache and host control assertions execute production functions/components. Voice errors/retry and next-session behavior remain covered.
- Version, forced TypeScript check and production build: exit 0 ([version](receipts/version.log), [typecheck](receipts/typecheck.log), [build](receipts/build.log)). Existing ineffective-dynamic-import/chunk-size warnings remain warnings. Whole-source lint was not rerun; inherited lint debt remains open, with no lint PASS or changed lint rules.
- These are engineering working-tree receipts: they truthfully retain base commit `41d5ad8` and `dirty:true`. Their content hash `a25cfbe8df79da26efb8b7ff19ae15127a32c86c8a76a2b60f386eafb17bd951` matched immediately after source commit `9eb4493`. They are not relabelled as clean independent qualification. [Identity](measurements/source-identity.json), [original comparison](measurements/tested-worktree-identity.json).
- Non-documentation fingerprint: `b680ac44b8c922474fe9340ef6d10f76f2d18c33c97571f10d2eb635bf0e3adf`, 1,248 entries, using the predecessor's documented sorted SHA-256 manifest algorithm. [Manifest](measurements/NON_DOCUMENTATION_SHA256SUMS). Documentation/evidence closeout must preserve it.
- Node v24.19.0; existing installed dependencies reused only after confirming identical lockfile bytes. No dependency/install changes, provider calls, owner-Mac/browser data access, full grid, stable integration, tag or release.

## Genuine browser evidence and measured results

Linux Chromium 154 / Canvas2D Lit; the neural/horizon renderer uses software WebGL. Isolated profiles, scripted loopback launcher, outbound requests blocked; no session started. Screenshots are actual application captures, not mockups. [Harnesses](../harness/), original measurement/console records remain alongside the final views.

| View | Evidence |
|---|---|
| Full, Lit/light and Lit/dark | [Light](browser/full-lit-light.png), [dark](browser/full-lit-dark.png) |
| Mini, Lit/light and Lit/dark | [Light](browser/mini-lit-light.png), [dark](browser/mini-lit-dark.png) |
| Same-layout deformation off/on | [Light off](browser/deformation-off-light.png), [light on](browser/deformation-on-light.png), [dark off](browser/deformation-off-dark.png), [dark on](browser/deformation-on-dark.png) |
| 1,000-character draft | [Light](browser/prompt-1000-light.png), [dark](browser/prompt-1000-dark.png) |
| Voice / readiness | [Voice light](browser/voice-menu-light.png), [voice dark](browser/voice-menu-dark.png), [readiness light](browser/readiness-light.png), [readiness dark](browser/readiness-dark.png) |
| Stacked model facts | [Light](browser/model-rail-light.png), [dark](browser/model-rail-dark.png) |
| Reduced-motion static opening | [Light](browser/reduced-motion-light.png), [dark](browser/reduced-motion-dark.png) |
| Constrained views | [1280 px](browser/responsive-1280.png), [900 px](browser/responsive-900.png), [640 px, settings unpinned](browser/responsive-640-unpinned.png) |

At 1440×900, full opening is 626×129 at (494,739), versus Opus's 576×129 at (540,731): 50 px wider, 8 px lower. Both themes report `rgb(0, 0, 0)`, one Surface Field canvas and one composer. In the live light and dark captures, 42/300/1,000-character multiline drafts leave the neural host rectangle **626×410.9375 at (494,327.0625)** and actual Event Horizon center **(807,532.53125)** / radii **495.92201815** identical. Editor height caps at 148 px with internal scrolling. Mini focuses its editor; Escape closes it and returns focus to the orb. Voice/readiness checks record no new non-GET mutation or session start. Fact values sit below titles and do not overflow the rail.

## Limitations, original failures and unresolved diagnostics

No evidence has been overwritten or converted to PASS. Successful requested views came from the completed light case in `browser-final`, dark/1280/900 cases in `browser-continuation`, and the separate reduced-motion capture. These were bounded resumptions; no permanent-suite grid was run.

- Initial capture scripts stopped on an ambiguous Restore locator, an inappropriate wait for a horizon CSS-hole flag, and later a hidden liveness readout at narrow widths. Original logs/partial measurements remain. One software-WebGL dark attempt fell back to a still renderer and its extra pointer-Restore action was intercepted by the fallback SVG. Subsequent live dark captures above are preserved separately; this is not a Mac-native PASS or a claim that fallback pointer behavior was fixed.
- With **both global side rails pinned at 640 px**, the existing app shell leaves only 28 px for the stage; the narrow screenshot/measurement is retained under development failures. Unpinning the existing settings rail gives a 300 px composer: the 1,000-character editor scrolls at 148 px and host/horizon rectangles stay unchanged. The 390 px case was not completed after that setup blocker. No global sidebar redesign or phone-layout PASS is claimed.
- An **extra exact-pixel-equality diagnostic remains unresolved**, not PASS. Geometry/bounds/cache assertions and actual A/B lattice changes pass, but raw Canvas readbacks differed outside the expected A/B patch. A/A control with zero push also changed by one channel level; Chromium emitted its readback-backend warning. A subsequent A/B control still had outside differences, so this does not prove a clean pixel comparison or conclusively attribute those differences to the void. An experimental clear-before-replace variant did not resolve it and was discarded: final product/test source is exactly `9eb4493`. The experimental one-file PASS in `receipts/lit-pixel-correction/` belongs only to that unretained working tree. Original diagnostic assertions/logs are preserved; none were weakened to manufacture PASS. See [A/A control](measurements/canvas-readback-control.json), [original diagnostic](receipts/browser-pixels.log), [alternative diagnostic](receipts/browser-pixels-final.log). Native canvas exports and comparison crops remain in development failures. Owner/planner can inspect this capture limitation at the visual gate; no pixel-identical exterior claim is made.
- Mac-native frame cost, installed voice quality, real Apple/Qwen settings/Swift SDK behavior and Gate D conversational yield remain owner checks. Carry forward ambient lifecycle, Logic Pro coexistence and Always On as deferred/unverified; Qwen recall automated check incomplete, missing warm M10 measurements, and imperfect first-attempt barge-in reliability remain unchanged.

## Owner visual smoke and resume point

Fetch `fix/v6.8.5.2-e1-owner-corrections` into your usual Mac checkout and use the normal `npm run dev` startup. No dependency version changed. Choose **Lit** in Diagnostics; use system light and dark appearance.

1. Inspect full and summoned Mini black openings, neutral recessed rims and genuinely bending surrounding cells. Compare the screenshots above. No Living preference change is required.
2. Type short, 300-character and 1,000-character multiline drafts without submitting. TAI/Horizon must stay fixed; scroll inside the bounded editor. Minimize/summon/Escape must keep the same draft and focus behavior.
3. Open Voice; inspect the real roster and shared saved choice. Check Readiness must show the current transport's real state/reason without starting a session or changing consent. Session-bound voice changes apply next session.
4. Inspect Qwen Thinking/Context/Top-K facts in the narrow settings rail. Test Reduce Motion: static black carved opening, no moving field.

Stop here for owner acceptance or redirection. **Do not start E2/E3/F, bump the version, run Luna's grid, merge or declare RELEASE from this checkpoint.**
