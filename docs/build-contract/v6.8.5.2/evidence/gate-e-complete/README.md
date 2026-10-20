# v6.8.5.2 — Gate E complete, owner visual acceptance pending

2026-10-20 · **GATE E COMPLETE — OWNER VISUAL ACCEPTANCE PENDING / NOT INDEPENDENTLY QUALIFIED / NOT RELEASED.**

The latest [owner authorization](../../OWNER_FINAL_GATE_E_AUTHORIZATION_2026_10_20.md) supersedes the earlier E1-only stop: E1 corrections, E2 and E3 are delivered together. Native rebuild/readiness GREEN is **owner reported**, preserved here; Gate E presentation is not owner accepted. Gate F belongs to Luna after acceptance. Application/package/lockfile remain **6.8.5.1**, consistently and intentionally; no version bump is authorized in this delivery.

## Frozen engineering source

Branch `fix/v6.8.5.2-e1-owner-corrections`.

- Final product/test SHA: **`95ba22fd9e90abeb8f153c816d1394e52393c76b`**.
- Git tree: `f5b9f724f54e5c28763ad4bec98c22fe5586779e`.
- Non-documentation fingerprint: **`cf8c8e15d7ac2340eac3b5874f1c97c19451dea9735f528a713ef3f4b16d5c0a`**, 1,248 tracked entries.
- Previous delivery `d35280c56939edff5de46103570498c4f0fd14d6` remains an ancestor. Intermediate Gate E checkpoint `ff1d74491e76f86aafe6fefe1b3b73cd73da4f2f` is preserved. The final follow-up adds only the Full toolbar's <=430px responsive rule; runtime TypeScript, tests, shader and dependencies are identical to that checkpoint.
- [Source receipt](source-identity-final.json), [per-file hashes](NON_DOCUMENTATION_FINAL_SHA256SUMS). Fingerprint is SHA-256 over sorted UTF-8 `<SHA256(file)>  <path>\n` lines, excluding `docs/`, `artifacts/`, and `*.md`.
- Gates A–D, prior qualification receipts, historical financial data, accepted neural renderer, native/session/consent authorities, lockfile and dependencies are preserved. No original evidence was relocated or deleted. Main remains qualified v6.8.5.1 `369e2685ccb26a1496aad0306d8410f8ff8d94cd`.

## Verified root causes and bounded changes

| Problem and source evidence | Corrective implementation |
| --- | --- |
| Fixed grid columns reserved an empty action slot; Full narrow containers and Mini default explicitly switched to two columns. Unequal inherited button rules also affected presentation. | `src/styles/71-v6852-void.css`, `src/components/LabComposer.tsx`: one nonwrapping row, equal 30px pill heights, identical padding/font/alignment; mount only genuine primary actions, with compact Mini Open/Send labels and full accessible names. Constrained widths use a deliberate horizontal toolbar, retaining one row. Full enables this before its longer fourth action can overflow an intermediate window. |
| Full was limited to 600px even with a roomy central stage. | Same CSS: centered `min(740px, calc(100% - 24px))`, lower anchor retained; qualified experiment track stays 210–250px. Composer remains outside stage/grid sizing. |
| Readiness was a floating portal; status/error information could overlay TAI. | `TaiConversation.tsx`, `TestLab.tsx`, `LabComposer.tsx`: readiness action reuses the existing probe; feedback is inside a fixed **34px** inline area. Expand its summary to read/scroll long detail within that same allocation. Route notices/errors share this area. No passive popover/Close ceremony. |
| Interactive menus preferred the space above the composer, covering the neural host. | `TaiConversation.tsx`'s existing menu-rectangle helper gains optional avoidance geometry. Voice and Destinations use side placement where space permits; existing bounded viewport behavior remains the fallback. Destination choices still use the real registry/parser and unsent plan. |
| A subtle rim and uniformly attenuated cached lattice did not create a readable aperture; old focused-card selectors could win the shadow cascade. | CSS root selectors now outrank the historical glass/focus selectors. Pure #000 interior, restrained neutral lit lip and black recess shadow survive focus/static states. `voidLattice.ts` and `renderer.canvas.ts` add a cached neutral intensity shoulder: nearby actual displaced segments catch light, then fade behind the opening. The 44px/22px geometry envelope is retained. No decorative hex border, additional renderer or per-pixel JavaScript. |
| Living needed the same neutral edge/extinction principle. | `src/surface/field.glsl.ts`: existing one-pass void branch adds entry extinction and neutral ink at the aperture. Existing renderer/program, watchdog and fallback remain. Lit is never promoted to Living by product code. |
| Portal Escape bubbled through Mini's capture handler and could close the composer first. Mini placement centered around changing editor height. The decorative still-net SVG could intercept Restore. | `TaiCompanion.tsx`: deliberate portal menu gets first Escape; dismiss then returns focus to the orb using its existing animation-frame callback. Side placement anchors to the dock's lower edge. CSS disables pointer interception only on the noninteractive fallback SVG. Neural rendering/lifecycle is unchanged. |

Tests changed only in `tests/mounted-ui/tai-void-composer.tsx` and `tests/mounted-ui/tai-model-cards.tsx`. They retain financial/session assertions and add edge-light/extinction bounds, reserved inline reporting, canonical draft transfer/remount and Mini menu ownership. Existing claim IDs and suite-intent declarations remain intact; no manifest/current-release promotion was made.

## Engineering results

- **4 files executed / 4 PASS / 0 failed, skipped, reused, unknown or not-run**, uncached against final source: `tai-composer.tsx`, `tai-void-composer.tsx`, `tai-model-cards.tsx`, `tai-stabilization.tsx`. [Final receipt](targeted-delivery/done.json), [summary](targeted-delivery/summary.json), [per-file logs](targeted-delivery/logs), [console](targeted-delivery.log).
- Version, forced typecheck and production build: **PASS**, exit 0. [Version](version-delivery.log), [typecheck](typecheck-delivery.log), [build](build-delivery.log). Existing build warnings are preserved. No whole-source lint PASS is claimed.
- This is **engineering evidence, not independent qualification**. Runner `dirty:true` metadata is retained: the frozen tracked source was clean, with untracked documentation/browser harness work. No receipt was sanitized. Documentation-only closeout is checked against the frozen non-documentation fingerprint separately.
- No full release grid, paid provider call, real native speech/capture/inference, main merge, tag or RELEASE claim.

## Rendered measurements and browser evidence

Owner supplied native display **3440×1440**. Chromium uses that CSS viewport at default zoom in an isolated profile; this is not a claim about Mac display scaling, GPU performance or native acceptance.

At 3440×1440, Full is **740×142px**, at `(1458,1266)`, with the experiment pane **250px** wide. Empty-state Full pills share **y=1328**, height **30px**, padding **0 12px**, identical font. Mini's empty opening is **440×138px**; all three pills share one top edge and 30px height. A valid primary action joins that same row; no empty slot is mounted.

Readiness, expanded status, five model selections and voice loading/loaded/unavailable states preserve the composer shell. Long multiline drafts grow only the input, up to **148px**, then scroll. The stage/neural host remains unchanged through 42/300/1,000 characters. One canonical draft moves Full → Mini → Full unchanged. Real keyboard checks cover menu-first Escape, Mini Escape and focus return, click/shortcut summon, no hover opening and one mounted input.

Resizing measurements: **1920/1720 → 740px**, **1440 → 560px**, **1280 → 404px**, **900 → 264px**, **640 with settings rail unpinned → 276px**. Constrained toolbars stay one row and scroll. The final 1300px-with-action check covers the additive breakpoint.

Screenshots and machine-readable rectangles are grouped below. Light native captures include the actual software-renderer disposition; dark source checkpoint and final source have identical rendered rules at all photographed widths. The final CSS addition only extends Full's scrolling treatment into the unphotographed intermediate band, independently checked at 1300px. This distinction is not source qualification.

- `browser-light-delivery/`: final-source native light Full/Mini, local Lit ON/OFF and close-ups, inline readiness, voice states, long draft and intermediate resize.
- `browser-dark-responsive/`: dark Full/Mini Lit ON/OFF and close-ups, all window sizes above, both reduced-motion static presentations, and original rectangle receipts.
- `browser-live-route/`: **live** neural/Event Horizon at 1720×1000, positive published center/radii, unchanged by long drafts, model selection and readiness; existing Living shader compiles/draws, then the isolated profile returns to Lit. Real Open destination prepares the exact visible unsent Generate draft with no provider request. No Retry was required in this successful capture.
- [Capture harness](../harness/gate-e-capture.mjs), [live/route/shader harness](../harness/gate-e-live-route.mjs).

## Preserved failures and limitations

- The original exact raw-pixel diagnostic remains **UNRESOLVED / NOT PASS**. Its old receipts and A/A rounding experiment remain untouched in [earlier E1 evidence](../owner-corrective-e1/README.md). New geometry/intensity proofs and screenshots do not manufacture an exact-pixel isolation PASS.
- At native-size software WebGL, some captures hit the existing first-frame timeout and use the honest still-network fallback. Their reasons remain in measurements. Separate live 1720×1000 evidence establishes actual Horizon stability; no Mac-native rendering/performance PASS is claimed. No timeout/watchdog was disabled or altered.
- At a 390px window the existing global navigation leaves only a 42px central opening even after unpinning settings. The composer remains bounded and its toolbar scrolls, but **phone usability is not passed**. Global shell/navigation redesign remains outside this correction.
- Early development captures sampled Mini before ResizeObserver/animation-frame placement settled, or checked focus before the documented focus-return animation frame. Final checks wait for actual layout/focus; originals remain, not overwritten.
- A blanket browser assertion that every POST was forbidden rejected the existing native readiness protocol. Source RCA: `brains/appleBrain.ts` invokes `senses/appleModel/availability` via `nativeClient.ts` POST. The final fixture admits only that exact read-only operation with empty args and rejects other invocations; no inference/session permission was broadened.
- The mounted fixture initially dispatched Node Event through LinkeDOM, then relied on a nonexistent global Element and LinkeDOM's remounted textarea `.value`. Production handlers now use a realm-independent `closest` check; the fixture exercises real capture/bubble handlers and verifies canonical value plus initial DOM text. Browser checks independently read the actual input value. All failed intermediate receipts remain.
- Owner reports native rebuild/readiness GREEN. Other historical native/voice/ambient/Logic Pro/Always On and imperfect barge-in observations remain as previously recorded, neither silently passed nor repaired here.

## Owner Mac smoke

Use the existing install and normal startup. No new dependency or native-source rebuild is required by these UI changes.

```bash
git fetch origin
git switch fix/v6.8.5.2-e1-owner-corrections
git pull --ff-only
npm run dev
```

1. At the normal 3440×1440 workspace in Lit, judge the 740px lower composer, readable experiment pane, black opening and local illuminated hex shoulder in both themes.
2. Check readiness and switch models/voices. Confirm a stable shell, compact inline outcome and readable expandable status; no session should start.
3. Type long multiline drafts. Resize the window through roomy/narrow desktop sizes. TAI/Horizon must stay fixed while typing; narrower controls use one intentional scrollable row.
4. Minimize TAI; hover must not open Mini. Click/shortcut to summon it, retain the exact draft, inspect equal pills and matching aperture. Escape closes a menu first, then Mini and returns focus. Restore should remain clickable in a still-network fallback.
5. Use a `/` destination and Open: draft is prepared unsent. Reduce Motion should retain the black carved opening without moving deformation.

## Gate F handoff — Luna, after owner acceptance

Gate E is delivered; **STOP for owner review**. After the owner accepts it and authorizes Gate F, Luna owns mechanical closeout:

1. Start from this branch/source, preserve all receipts and owner exceptions. Bump only to **6.8.5.2** in `package.json`, both lockfile version authorities and `src/types.ts`; do not change dependency versions.
2. Update `src/pages/Releases.tsx` and established current build/release records honestly. Preserve historical version identities, frozen owner-plan hashes and historical qualification results.
3. Register v6.8.5.2 in `src/utils/bench/suites.ts`, all 17 blocking suites and required new regressions. Reconcile the **17 existing** claims in `V6_8_5_2_QUALIFICATION_CLAIM_DELTA.md` with strict parser/intent/evidence authority (`planClaims.ts`, `planIntent.ts`). Do not remove claims or weaken assertions to achieve currentness.
4. Freeze a **new Gate F SHA/tree/fingerprint** after those authorized mechanical changes; this Gate E SHA is not a version-bumped qualification source. Run independent checks/qualification only under the owner's Gate F authorization; reports/logs/markers remain outside a clean checkout. Report actual selected/executed counts, never copy historical totals.
5. Any real application or test failure goes back to the owner; Luna must not undertake feature repairs. No baseline merge, tag or release authority is granted here.

Complete external evidence archive: `/workspace/artifacts/LocAI-v6852-gate-e-evidence.tar.gz` · SHA-256 `81dc2ab1177281b457e1b6664647c1ccf912610491956e7ce20a4d907b86030f`. All 192 archived file checksums independently verified. [Archive receipt](EXTERNAL_EVIDENCE_ARCHIVE.json); `SHA256SUMS` covers the committed packet.
