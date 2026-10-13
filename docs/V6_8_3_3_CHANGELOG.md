# LocAI v6.8.3.3 — changelog (candidate)

Latest qualification update: the owner-authorized clean, uncached grid at `94815e9994ea1eb04b2b29730e02a56bacd049e9` passed **216/216**, with zero reused/skipped/failed/unknown/not-run tests. Version/type/build checks and all four exact-source targeted regressions passed. The original external receipts are archived in [final-qualified-grid](qualification/v6.8.3.3/final-qualified-grid/README.md). No product change or repeated grid occurred during archival. Integration remains pending at this documentation checkpoint; NOT RELEASED. Earlier statuses below remain historical.

Integration completion: #42 → #40 → #34 → stable was integrated with ordinary authenticated Git pushes and explicit history-preserving merge commits. Integrated v6.8.3.3 source baseline: `5a1721d96a07d296f77b129b83313ee56d5c8dff` on the unchanged default branch `v6.8.3.2`; all non-documentation files equal `94815e9`. Earlier integration-pending wording is superseded. API/UI PR status and description updates remain inaccessible; all PR heads are integrated and their merge refs are absent. No official RELEASE or tag is claimed. See [integration evidence](qualification/v6.8.3.3/final-qualified-grid/integration.json).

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

## Owner acceptance and final qualification closeout — 2026-10-12

The owner has accepted v6.8.3.3, including the final mini TAI and Gallery Test Lab Radial preview with future-work notes. Tesseract and the Global Ledger outcome remain owner-accepted with the recorded verification exceptions and approximately `$0.31` settlement. The preview remains in Test Lab; production Gallery promotion is future work. The preceding owner-pending text records the state at that earlier checkpoint and is superseded by this owner decision.

The required checks passed (`check:version`, `typecheck`, `build`). The one corrected-source uncached full grid ran on `b480ec1c96a3ef895edaaf75c203a42dde0bde08` and finished **216 executed / 212 passed / 4 failed / 0 reused / 0 skipped / 0 unknown / 0 not run** (exit 1). Two failures are mounted UI assertions (`app-root.tsx`, `mission-control-composition.tsx`); two benchmark-integrity assertions still require owner smokes to be pending despite the newer owner acceptance. The runner also recorded a dirty worktree due to an untracked report-start timestamp. See the [qualification manifest and receipts](qualification/v6.8.3.3/final-corrected-grid/qualification-manifest.md). This run does not qualify the source. The historical 216/216 report remains tied to `23d2d4c` only.

Because the gate failed, PR #42, #40 and #34 remain unmerged and `v6.8.3.2` remains the integration baseline. No issue was closed and no release tag/designation was created. The candidate remains **OWNER ACCEPTED / CANDIDATE / BLOCKED** pending failure review and a separately authorized future qualification attempt.

## Targeted qualification corrections

The four failures from the `b480ec1` attempt were corrected in isolated branch `fix/v6.8.3.3-final-qualification-corrections`: Gallery copy now states “PREVIEW, not promoted” and Test Lab-only availability; popover layout observation safely accepts non-DOM test-renderer refs; current owner acceptance is distinguished from the historical pending-owner claim matrix; and the prior frozen claim checks still block unearned RELEASE claims. All four affected test files pass uncached targeted execution. `check:version`, typecheck, and build pass. Full details and receipts: [corrective checkpoint](qualification/v6.8.3.3/final-qualification-corrections/README.md).

No complete grid was repeated. The runner remains unchanged; the next authorized full run should use the [clean-tree report setup](qualification/v6.8.3.3/final-corrected-grid-setup.md), with report output and start markers outside the checkout. Candidate remains **OWNER ACCEPTED / CANDIDATE / BLOCKED — NOT RELEASED** pending separate authorization and successful clean-tree qualification.
