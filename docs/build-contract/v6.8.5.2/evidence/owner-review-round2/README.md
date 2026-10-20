# v6.8.5.2 — E1 owner review round 2 corrective checkpoint

2026-10-20 · **ENGINEERING CHECKPOINT / E1 OWNER VISUAL HOLD / NOT QUALIFIED / NOT RELEASED.**

The owner has **not accepted E1**. This implements the [round-two instructions](../../OWNER_E1_ROUND_2_CORRECTIONS_2026_10_20.md), then stops. Remaining E2/E3/F, version bump and Luna qualification require owner approval. Package/source remain consistently **6.8.5.1** until Gate F. No full grid, provider call, native session, main merge or tag was performed.

## Source and preservation

- Branch: `fix/v6.8.5.2-e1-owner-corrections`.
- Previous pushed checkpoint: `9d3e64c5526260c3de4597915b90cb84fd537369`, retained as an ancestor.
- Corrected product/test commit: **`e8a28e8d176d1c3959788537c71b4aabb7525e02`**.
- Product/test commit tree: `d590257071b7216f2be2c23b1231d450a62f71ff`.
- Non-documentation SHA-256 fingerprint: **`adf35f79a31681298df47ec903bfcaf3d6cf28cacc28552f38c9280b6ac2b711`**, 1,248 entries. [Identity](source-identity.json), [file hashes](source-fingerprint.txt). Algorithm: SHA-256 of sorted UTF-8 lines `<SHA256(file)>  <git path>\n`, excluding `docs/`, `artifacts/` and `*.md`.
- Main remains qualified v6.8.5.1 `369e2685ccb26a1496aad0306d8410f8ff8d94cd`; Opus branch remains `41d5ad8379d17c76444c8b0107b07d4116a1f603`.
- Historical qualification records, earlier E1 evidence, financial/native/session authorities, renderer lifecycle, dependencies, lockfile, release manifest and permanent claim declarations are unchanged. Documentation closeout is checked against the fingerprint above.

## Verified causes and changes

| Owner observation / source cause | Correction and exact files |
| --- | --- |
| The prior E1 CSS overrode the qualified 210–250px experiment track with 180–210px and let the composer span the center's entire width. | `src/styles/71-v6852-void.css`: remove that track override, inherit qualified typography, center the composer at `min(600px, calc(100% - 24px))`; retain its lower bottom anchor and sizing independent of the stage. No artificial Horizon shrink or surface-tier promotion. |
| Readiness result text flowed into the footer; route plans, draft previews and messages flowed into the composer body. Primary/voice content could change wrapping. | `src/components/LabComposer.tsx`, `src/components/tai/TaiConversation.tsx`, `src/pages/TestLab.tsx`, same CSS: fixed footer slots; anchored readiness portal using existing menu-placement geometry; on-demand Destinations details containing the real registry select, route preview and ambiguity choices. Errors/notices float above the shell. Existing bounded input growth/scrolling remains. |
| An invalid/absent plan still displayed a disabled Open destination action. | `LabComposer.tsx`: show Open destination only for a resolved, ready destination; retain Send to TAI when eligible, existing Enter behavior, unsent draft routing and explicit provider-send authority. Destinations remains available while typing. |
| Compact Voice could display the persisted technical ID before the roster arrived. | `TaiConversation.tsx`: `Voice · Loading…` during actual discovery, a human-readable name after discovery, `Voice unavailable` on error/missing selection. Before discovery, `Voice · Choose…` accurately invites the existing lazy discovery action. Technical IDs remain in tooltips and persisted preferences. Fixed footer slots prevent roster/menu changes from resizing the shell. No automatic helper/session launch was added. |
| Voice and readiness actions were rendered both in the composer and session panel. | `TestLab.tsx` sets `composerOwnsControls`; `TaiConversation.tsx` omits duplicate action controls for this host. Other hosts retain their controls. Model cards, settings, advanced tuning, consent, session actions and readiness diagnostics remain. |
| The shared void envelope extended 96px with 18px push, much broader than the requested local opening. | `src/surface/voidField.ts`: 44px band / 22px push, bounded maxima 64/24px, same smooth falloff and emergence. Existing `voidLattice`, Lit Canvas2D cache and Living shader consume the same settings. Neutral edge light is strengthened in light mode; black interior and static fallback remain. No new renderer, broad ripple, bloom or provider tint. |

Tests changed only in `tests/mounted-ui/tai-void-composer.tsx` and `tests/mounted-ui/tai-model-cards.tsx`: verify the narrower actual geometry contract, single action ownership, portal feedback, truthful compact voice states and the unchanged active-versus-next transport rule. Existing financial/session assertions remain.

## Focused engineering checks

| Check | Result / original receipt |
| --- | --- |
| Final uncached directly affected files: `tai-composer.tsx`, `tai-model-cards.tsx`, `tai-void-composer.tsx` | **3 executed / 3 PASS / 0 fail, skip, reuse, unknown or not-run**, exit 0. [Summary](targeted-final/summary.json), [completion](targeted-final/done.json), [per-file logs](targeted-final/logs), [console](targeted-final.log). |
| Version | PASS, exit 0, consistent 6.8.5.1 at this E1 hold. [Log](version.log). |
| Forced typecheck | PASS, exit 0. [Log](typecheck-final.log). |
| Production build | PASS, exit 0. Existing bundle-size/dynamic-import warnings are recorded, not erased. [Log](build.log). |
| Browser functional/layout checks | Completed exit 0; [measurements](browser-final/measurements.json), [console](browser-final.log), [harness](../harness/void-round2-capture.mjs). Isolated Chromium profile, scripted loopback/native roster only, no real provider/native session. |

These are **development checks**, not independent qualification. Original runner metadata remains `dirty:true`: tracked product/test source was clean at `e8a28e8`; the untracked browser harness was documentation/evidence work. Its actual receipt hash is retained without alteration. Source freeze identity and final clean delivery are recorded separately. Whole-source lint was not rerun or declared passing.

The first focused attempt was 2/3 PASS: an incorrect new expectation treated active Qwen text readiness as disabled. The actual local-model readiness path is legitimate; the corrected assertion verifies its anchored result and still forbids contacting next-session Gemini. Both original failure and subsequent focused results are retained. The initial in-progress JSX syntax error is also retained in its original log.

## Real-app screenshots and measured behavior

At **1440×900**, experiment track **250px**, inherited paragraph typography **12.5px**; full composer **560×141** at `(548,727)` throughout readiness, three model selections and all voice discovery states. The prior E1 composer was 626px wide and its experiment track 210px. Full input grows only to 148px; the 1,000-character multiline draft has 335px scroll height. Stage, neural host and actual Event Horizon center/radii are identical through 42/300/1,000-character drafts. Full Horizon radius remains `495.9220181500001px`; the center moves only with restoration of the experiment track, not with text. Mini settles at **440×170**, with the same control hierarchy in two compact rows.

| Evidence | Light | Dark |
| --- | --- | --- |
| Full layout / active renderer | [Full Lit](browser-live-light/live-lit-full-light-on.png) | [Full](browser-final/full-dark.png) |
| Readiness anchored outside shell | [Readiness](browser-final/readiness-light.png) | [Readiness](browser-final/readiness-dark.png) |
| Model change, same shell | [Gemini](browser-final/model-gemini-live-free-light.png) | [Gemini](browser-final/model-gemini-live-free-dark.png) |
| Voice loading | [Loading](browser-final/voice-loading-light.png) | [Loading](browser-final/voice-loading-dark.png) |
| Human-readable selected voice | [Lee](browser-final/voice-loaded-light.png) | [Lee](browser-final/voice-loaded-dark.png) |
| Explicit roster failure | [Unavailable](browser-final/voice-unavailable-light.png) | [Unavailable](browser-final/voice-unavailable-dark.png) |
| Route details outside shell | [Destination](browser-final/destination-details-light.png) | [Destination](browser-final/destination-details-dark.png) |
| Long prompt, bounded input | [1,000 characters](browser-final/prompt-1000-light.png) | [1,000 characters](browser-final/prompt-1000-dark.png) |
| Full local Lit OFF / ON | [OFF](browser-live-light/live-lit-full-light-off.png) / [ON](browser-live-light/live-lit-full-light-on.png) | [OFF](browser-final/lit-full-dark-off.png) / [ON](browser-final/lit-full-dark-on.png) |
| Mini controls and local Lit OFF / ON | [OFF](browser-live-light/live-lit-mini-light-off.png) / [ON](browser-live-light/live-lit-mini-light-on.png) | [OFF](browser-final/lit-mini-dark-off.png) / [ON](browser-final/lit-mini-dark-on.png) |
| Reduced-motion static fallback | [Static](browser-final/reduced-light.png) | [Static](browser-final/reduced-dark.png) |

Additional local crops and all final measurements are in `browser-final/`. The 44px band is verified geometrically to produce no point displacement beyond it. These screenshots are visual comparisons, **not a passed exact-pixel assertion**.

## Preserved limitations and original capture failures

- The previous raw-pixel diagnostic remains **UNRESOLVED / NOT PASS**. Its A/A rounding behavior and unsuccessful compositing experiment remain in the [original E1 evidence](../owner-corrective-e1/README.md). No new pixel-isolation claim replaces them; Canvas compositing was not changed in this round.
- Software WebGL hit the existing first-frame timeout during some light-mode captures; those screenshots and measured fallback reasons remain. The final functional set's light view uses the honest still-network fallback. A separate fresh light capture, after build completion, obtained the live neural renderer with **no retry**: [supplementary receipt](browser-live-light/measurements.json), [harness](../harness/void-round2-live-light.mjs). Dark final captures also show the live renderer. Neither result is a Mac-native graphics/performance PASS. No watchdog, renderer or neural lifecycle code was changed.
- Early capture `browser-initial` lacked the isolated profile's project-name-store initialization, so a route correctly had no ready Open action. The harness now invokes the real shared store loader in its isolated profile before route checks.
- Early light/dark Mini A/B captures measured during the opening scale animation; taking a screenshot finished that animation and invalidated the comparison. Final harness explicitly awaits the real animation's completion before measuring. Those original failures and partial measurements remain; assertions were not relaxed.
- The prior 640px dual-pinned global-shell width limitation remains documented and was not reopened here. This round does not claim new phone/responsive acceptance.
- Native voice names/availability are scripted browser evidence, not a new Mac voice-discovery acceptance. All owner-native deferred checks remain pending as previously recorded.

## Owner visual re-smoke, then stop

1. Pull this branch. Confirm the experiment pane is readable and the lower centered composer has balanced proportions in Lit.
2. Check readiness and switch models: the shell stays fixed; outcomes appear in the anchored feedback. A running session still owns its actual mode; choices never start a session.
3. Open Voice: compact loading → human-readable name; a genuine failure reads unavailable. Confirm one set of actions in the composer and preserved sidebar settings/diagnostics.
4. Try a valid `/` destination and long multiline draft: one appropriate Open action, on-demand route detail, unsent draft; input scrolls without moving TAI/Horizon.
5. Compare the local opening in light/dark and Mini, including reduced motion. Judge the edge light and nearest-row deformation on the Mac.

**Return to E1 OWNER VISUAL HOLD. E2/E3/F and qualification are not authorized yet.**

Complete external evidence archive: `/workspace/artifacts/LocAI-v6852-e1-round2-evidence.tar.gz` · SHA-256 `0800510b57172e119f038f01cd34d09d24fa5b4e06e5329a158eab253c7f8e0a`. [Archive receipt](EXTERNAL_EVIDENCE_ARCHIVE.json); `SHA256SUMS` independently covers this committed evidence folder. Historical E1 archive and all earlier qualification receipts remain intact.
