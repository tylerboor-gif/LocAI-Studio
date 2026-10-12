# v6.8.3.3 — Final bounded visual reissue: mini TAI + Gallery radial preview

**Date:** 2026-10-12 · **Stage:** CANDIDATE / BLOCKED · **Version:** stays **6.8.3.3**. **Branch baseline:** latest `fix/v6.8.3.3-corrective-closure` (draft PR #40, based on PR #34). **This is NOT v6.8.3.4 and not a new feature expansion.**

## Why

The owner's retained Tesseract Mini job now reaches **Complete** through explicit **owner acceptance with verification exceptions**; Global Ledger displays **Owner accepted · verification exceptions preserved** while keeping the original ~$0.31 settled/deduced spend. **Do not touch this accepted lifecycle or its persistent IndexedDB data, verifier evidence, receipts or authorization.**

The final visual review leaves exactly **two bounded tasks**.

### A. Mini TAI neural resurrection — Issue #36

Read **[the owner before/after reference crops](../owner-evidence/v6.8.3.3/mini-tai/README.md)**, as well as the issue. The **BEFORE** mini has a vivid luminous neural center, flowing strands, layers/rings and atmospheric depth, but unwanted **opaque circular disk/bezel/outline**. The **AFTER** PR #40 mini removes the bezel but renders as a faint, shriveled wireframe knot at the extreme bottom-right; this is an owner-visual FAIL.

**Required:** Restore distinctive bright central energy, transparent/glowing connective field, readable fine connections, organic motion, sensible mini scale and margin **without restoring any hard sphere/disk/circle container**. Reuse exactly the existing neural canvas/renderer/state machinery. Preserve full-size TAI, its atmospheric presentation and readable interactive popovers. No duplicate visuals, new microphone, always-on listener, provider call or novel effect. Source-audit current alpha/clear/compositing, glow, device pixel ratio, mini camera/scale, backdrop/contrast, and CSS before changing; no speculative rebuild. Capture side-by-side real-browser BEFORE target vs NEW corrected mini at light/dark plus a short actual mini animation/restore check, including reduced-motion where supported. Mark visual **PENDING owner** until approved.

### B. Gallery Radial Send-To *preview* layout — Issue #19

The current preview's radial is finally on the card and provider accent identity is improved; preserve that work. But the preview card displaced the **full-size artwork** into the center of the radial and left a large empty image area. That is **not** the real Gallery entry hierarchy.

**Actual Gallery layout:** **full-size image preview at top** → prompt, generation metadata, settings and notes as currently presented → **existing Radial Send-To as the replacement for the grouped provider/action destination button array** → unchanged footer utilities (**Use Prompt, Copy Prompt, View Full, Download**, plus management controls). No secondary Send To launcher. Keep natural artwork size and image identity. At Gallery's radial hub use a compact neutral routing/action glyph, **NOT a mini copy of the image**. Respect layout widths, note fields, role/provider grouping, accessible focus/hover/click, responsive/narrow, true unavailable states, routing provenance and exact eligible vision-model drafts, with no auto-send/upload/spend. Reuse one existing radial engine/registries/capability contracts and source binding. **Only revise the isolated Test Lab Gallery-entry preview/mockup. Do not modify or graduate production Gallery button array.**

**Distinct future TAI use (#33):** In a *separately authorized* future TAI image-drop implementation, a dropped image **does belong condensed at the radial center**. That is host-specific and must not contaminate Gallery placement. Do not implement #33 in this final reissue.

## Hard boundaries

1. No version bump, no broad Hub viewport `#3` repair, no unrelated popover/red-X overhaul, no Ledger visualization redesign, no model additions #39, no package/dependency churn, no unrelated file changes.
2. Preserve all original v6.8.3.3 and PR #40 qualification receipts. No full grid without later explicit owner authorization. Do not re-run historical successful suites merely to feel good; use minimal changed-component targeted tests + source-qualified Chromium screenshots/interaction checks. If a test requires unavailable Mac/paid access, report it **pending**.
3. No real paid provider calls, automatic sends, secret transmission, autonomous model installation/removal, financial authority changes, branch merge or Issue closure.
4. Keep this as a **new, isolated commit/branch from current PR #40 HEAD**. Do not rewrite PR #40/PR #34 history. Deliver committed corrections for owner review, with clear cherry-pick/PR instructions; do not merge.
5. Owner visual smoke determines approval. Preserve current working Tesseract owner-acceptance and Global Ledger state; no alteration of old artifacts, historical FAIL/UNVERIFIED evidence, jobs or settled costs.

## Mandatory documentation and release-note updates

After corrections, update **`docs/V6_8_3_3_CHANGELOG.md`**, **`docs/V6_8_3_3_ISSUE_STATUS.md`**, **`docs/V6_8_3_3_CORRECTIVE_CHECKPOINT.md`**, **`BUILD_STATE.md`**, and the applicable repo **release notes / README or `RESUME.md` if present**. Record exact source/visual changes, before/after evidence paths, targeted test facts (executed vs reused vs unrun), owner visual **PENDING** labels, unchanged version and PR/branch SHAs. If an RN file doesn't exist, extend the established change-log/release-note location; do not create parallel competing release authority. Existing full-grid 216/216 result belonged to the *earlier* candidate, **not** automatically the new corrected commit.

**Deliver:** one bounded corrective commit/branch and review link; image/video captures of new mini & authentic Gallery entry preview (artwork → metadata → radial → footer); focused test outputs; specific owner click-through checklist; accurate issue status; updated docs and RNs. **Stop. CANDIDATE/BLOCKED until owner smoke and one later authorized final qualification.**

Related issues: [#36](https://github.com/tylerboor-gif/LocAI-Studio/issues/36), [#19](https://github.com/tylerboor-gif/LocAI-Studio/issues/19), [#33 future](https://github.com/tylerboor-gif/LocAI-Studio/issues/33), [PR #40](https://github.com/tylerboor-gif/LocAI-Studio/pull/40).
