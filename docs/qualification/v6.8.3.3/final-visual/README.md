# Final bounded visual reissue — v6.8.3.3

**CANDIDATE / BLOCKED. #19 and #36: OWNER VISUAL PENDING.** Parent: `40d23a22798aadb1662644e4fe6cdea892d01570`; isolated branch `fix/v6.8.3.3-final-visual-reissue`. Authority: `docs/build-contract/V6_8_3_3_FINAL_VISUAL_REISSUE_MINI_TAI_GALLERY_2026_10_12.md`. No version bump, issue closure, merge, paid call or full qualification.

## Source audit and corrections

Mini regression: `2f7519f` bypassed the existing bloom composer whenever compact, retaining only direct wire/point rendering. Removing the CSS bezel was appropriate; losing the glow was not. Restoring the composer exposed blur-buffer alpha and display-range/premultiplication problems: the first development capture showed a rectangular field. The final compact-only compositing pass derives coverage from emitted light, clamps display RGB, premultiplies correctly and softly reaches zero at the framebuffer edges. It adds no neural geometry, fake energy, listening or provider authority. The same core, nodes, connections, rings, bloom and animation/session lifecycle remain. The final pass is disabled full-size, where the existing OutputPass remains the last enabled pass. Compact clear is black/alpha 0; full-size clear stays the original dark field/alpha 1. No CSS bezel, disk, border or shadow was restored.

Mini desktop host: 132→164 px, margins 22→32 px right and 22→30 px bottom; narrow host 96→132 px. Existing camera/rest-scale formula and compact DPR cap 1.5 are unchanged. Comparisons use pinned Balanced (180 nodes), the same renderer source and volatility, with no synthetic input/energy event. Low-tier/no-WebGL fallbacks retain their existing lower-detail limitations; no quality tier is silently promoted.

Gallery regression: the previous host put interaction before the image/metadata, hid `.grp-image` in radial mode and always used the artwork as the wheel's center. The preview now mirrors `Gallery.tsx`: 560 px card, original 260 px contained artwork at the top, prompt/model/generation metadata, negative prompt/settings, read-only canonical entry note, radial replacing the destination array, then footer utilities and management mock controls. These controls remain disabled and explicitly labelled preview; no production handlers are promoted. The host supplies a neutral routing glyph. Standalone rehearsal still uses its image center. Hosted radial geometry measures the actual padded interaction area's width rather than the outer card, preserving existing sectors/glyphs/accents/routes/slots and narrow fallback. Original full source bytes remain bound to unsent drafts and receipts.

## Browser evidence

| Artifact | Meaning |
|---|---|
| `mini-comparison-light.png`, `mini-comparison-dark.png` | Side-by-side old neural rendering with unwanted bezel vs corrected transparent mini |
| `mini-target-*.png` | Controlled browser reproduction of `f5379c0` renderer + its original dock CSS, carried in a temporary copy of the checkpoint |
| `mini-corrected-*.png`, `mini-browser.json` | Current source, same Balanced fixture; 180 nodes, bloom on, border 0, no shadow, RGBA corner `[0,0,0,0]` |
| `mini-animation.webm` | Approximately two seconds captured from the actual existing neural canvas stream; no synthetic animation |
| `mini-test-lab.png`, `tai-restored-full-size.png`, `mini-lifecycle.json` | Real Test Lab: same canvas docks, restores full-size and returns to mini; zero provider calls |
| `mini-reduced-motion.png` | Actual reduced-motion render: one frame before and after a 500 ms observation; no continuous animation |
| `gallery-card-1440-light.png`, `gallery-card-900-dark.png`, `gallery-card-420-light.png` | Full production preview component with seeded, clearly labelled Gallery fixture records; artwork → metadata/settings/note → radial → footer |
| `gallery-draft-*.png`, `gallery-browser.json` | Capability-qualified OpenAI draft on exact eligible models, same full image URI, None/$0 receipt, unchanged Gallery record, zero provider calls; 420 px uses list fallback |

Owner reference crops under `docs/owner-evidence/v6.8.3.3/mini-tai/` are preserved unchanged. These captures are Linux Chromium/SwiftShader and controlled fixtures, not the owner's Mac or Gallery. The Test Lab lifecycle capture extends only its first-frame watchdog from 4 to 40 seconds to accommodate software shader compilation; product timeout is unchanged. External font/app-builder assets were blocked, separately from provider calls. Neither a capture nor zero provider calls proves Mac visual approval.

Harnesses are in `harness/`. They use existing source components, fresh browser contexts and no real credentials. `LOCAI_PLAYWRIGHT_MODULE` and `LOCAI_CHROMIUM_EXECUTABLE` can locate local tools. Current source is served on 5174. Mini comparison additionally needs a temporary checkpoint source copy on 5175 with only `taiScene.ts` and `51-v681-tai.css` restored from `f5379c0`; do not alter PR #40 or owner data to recreate it. Gallery drafts use existing deterministic credential-presence metadata, not API keys. No browser fixture modifies the owner's IndexedDB.

## Targeted testing

`node scripts/run-suites.mjs --suite mounted-ui tai-companion gallery-radial-preview radial-wheel radial-slot-closure --report --report-dir .locai/final-visual-tested`

**4 files EXECUTED / 4 PASS / 0 reused / 0 skipped / 0 failed / 0 unknown.** Detailed current-run receipts: `targeted/`. The TAI regression verifies the compact mode uses its available composer, transparency clear, full-size restoration and single-canvas lifecycle. Gallery regression verifies image-first ordering, metadata-before-radial, footer-after-radial, neutral hub without artwork, exact source binding, qualified drafts and zero Gallery/provider writes. `npm run typecheck`: PASS (`typecheck.log`). No full release grid or full build was run in this bounded visual pass. The earlier 216/216 result does not qualify this commit.

Early source typing errors (fixture quality and legacy input-count typing) were corrected before final typecheck. Restoring bloom alone, and the first alpha reconstruction, produced visibly unacceptable fields; these were development experiments, not claimed passes. The final browser captures above verify the corrected output.

## Owner smoke — no send, generation or paid call

1. In Test Lab, minimize TAI in light/dark themes. Compare the bright center, flowing connections and rings with the preserved BEFORE reference; confirm no enclosing disk/bezel/hard boundary and sensible scale/margin.
2. Restore, minimize again, and enable reduced motion. Confirm continuing session/canvas identity, unchanged full-size appearance/popover readability and appropriate still behavior. Low/no-WebGL tiers may be less detailed; report actual quality and browser if this occurs.
3. Gallery entry preview: inspect your full artwork at the top, prompt/settings/note below, radial after them with a neutral hub, and footer controls last. Resize to a narrow workspace. No tiny artwork should appear at the routing center.
4. Select an eligible image-chat route; inspect model, same-image draft and None/$0 receipt. Do not send. Verify the actual Gallery and conversation remain unchanged.
5. Give owner visual approval or adjustments for #36 and #19. Until then both remain OWNER VISUAL PENDING; final qualification awaits separate authorization.

Tesseract owner acceptance and Global Ledger reporting were not modified or re-exercised. The owner-tested outcome recorded by the committed plan remains accepted, with original verifier exceptions and ~$0.31 settlement preserved. No Hub viewport work, popover redesign, Ledger rebuild, TAI image-drop or model changes occurred.


## Changed-file summary

- Mini: `src/components/tai/taiScene.ts`, `src/styles/51-v681-tai.css`.
- Gallery preview/shared hosting only: `src/components/GalleryRadialPreview.tsx`, `src/components/RadialSendTo.tsx`, `src/styles/49-v680-test-lab.css`.
- Direct regressions: `tests/mounted-ui/tai-companion.tsx`, `tests/mounted-ui/gallery-radial-preview.tsx`; existing radial-wheel/slot regressions executed unchanged.
- Required status/release documentation: `BUILD_STATE.md`, `RESUME.md`, `docs/V6_8_3_3_CHANGELOG.md`, `docs/V6_8_3_3_ISSUE_STATUS.md`, `docs/V6_8_3_3_CORRECTIVE_CHECKPOINT.md`, `src/pages/Releases.tsx`, and this evidence folder.

No Hub lifecycle/ownership, Global Ledger, canonical financial/persistence, production Gallery, package manifest/lockfile or model registry source changed.
