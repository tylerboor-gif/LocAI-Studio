# LocAI v6.8.3.3 — changelog (candidate)

Development candidate under the frozen v6.8.3.3 build contract. Delivered as one pull request into `v6.8.3.2`; not merged, not released.

## Hub (Mission Control)
- **#3 D-01** Page head compacted in the Hub height authority (`29-v662.css`): measured 147→97 px at 1920×1080 and 240→132 px at 1440×900 (pinned). Scoreboard role lanes fold, with their reserved column, only when the banner is too narrow. `.hub-main` stays the only scroller.
- **#4** Task Inspector and context popovers honor the shell's `--rail-w` (pinned rail no longer covers 256 px of the inspector).
- **#5** One toolbar row: tabs · context pills · commands, wrapping gracefully.
- **#6** One pill per fact. "Owner review locked" lives inside the Blocked pill (same panel, same actions, not default-open). Attention lists only what Blocked does not cover. The executed-job goal and extra readiness reasons are one-line disclosures.
- **#2 C-01** The owner-exception offer's guards are now 16 named terms with identical logic. A read-only "Why there is no owner-exception path" disclosure names the failing guard; nothing is relaxed and recorded failures are unchanged. A repair-ceiling halt is now classified as a verification block, not "Spend ceiling".

## TAI (Test Lab)
- **#29** The Grok paid disclosure fits the rail (bounded grid track). Only the rate-source citation is a disclosure.
- **#32** The radial falloff masks only the renderer/fallback visual. Hover cards and stage controls are legible, and the card opens toward the stage interior.

## Governor / local models
- **#14** Laya is retired (derived registry, NOT QUALIFIED). It is no longer re-added on load, refused for new auditions, and its history remains readable. The supervisor and worker have no default model. Hub Local Scribe requires a text-capable Ollama model and reports "Local worker unavailable" otherwise, with no paid substitute. Owner-only removal guide added.

## Radial
- **#19** Gallery entry-card radial preview in Test Lab, composing the existing engine, plus capability-checked Interact "Chat · image input" routes. PREVIEW, not promoted.

## Qualification
New regressions: `owner-exception-eligibility`, `hub-toolbar-consolidation`, `tai-rail-legibility`, `local-model-retirement`, `gallery-radial-preview`. Two Laya tests were moved to the retired premise with explicit history coverage. Full-grid result: `docs/qualification/v6.8.3.3/final-report.md`.


Corrective implementation checkpoint (same version, owner acceptance pending): [V6_8_3_3_CORRECTIVE_CHECKPOINT.md](V6_8_3_3_CORRECTIVE_CHECKPOINT.md). Original frozen-candidate evidence above is preserved; corrected-tree final qualification is not yet authorized.


## Final bounded visual reissue — owner review pending

Same **6.8.3.3**, parent `40d23a2`, isolated `fix/v6.8.3.3-final-visual-reissue`. Mini TAI regains existing bloom/core depth with light-derived transparent compositing, no enclosing bezel, and improved mini size/margins; full-size rendering remains on its original output path. Gallery preview restores the actual image-first hierarchy, canonical settings/note, neutral radial hub and footer utility/management mock controls. Source identity, accents, exact-model draft eligibility and shared radial behavior are retained. Production Gallery, Tesseract acceptance, Ledger, finance and persistence are unchanged.

Four directly relevant test files passed execution; typecheck and source-qualified Chromium visual/interaction checks passed. Mini light/dark comparison, animation, restore/reduced-motion evidence and realistic responsive Gallery captures: [final visual report](qualification/v6.8.3.3/final-visual/README.md). No full qualification; previous 216/216 receipts are historical evidence only. **#19/#36 OWNER VISUAL PENDING; CANDIDATE / BLOCKED.**
