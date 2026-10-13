# v6.8.3.3 Checkpoint C — Hub UX and pinned-rail debt

All browser numbers below come from Chromium with a FIXTURE job (`harness/c.mjs`); screenshots are in `gate-c/shots/`. Not tested here: real macOS rendering, zoom, touch.

## C1 · #4 — pinned rail collisions — FIXED, OWNER VISUAL PENDING

Root cause (measured at Gate A): neither the Task Inspector (`position:fixed; right:16px`) nor the context-pill popovers (`placeOwnerPopover` clamped to `window.innerWidth`) read the shell's own reservation authority `--rail-w`, which is 272 px when pinned and 0 when the rail is an overlay.

- `57-v6831.css`: the inspector ends at `right: calc(var(--rail-w) + 16px)`, and its width is bounded by the workspace. It is still `position: fixed`, so the existing v6.8.3.1 source contract still holds.
- `popoverPlacement.workspaceViewport()` is the window minus `--rail-w`. It is used by `MissionHeader` context pills and `RoundtableEconomicsPills`, the only two `placeOwnerPopover` callers.

| Viewport | Rail | Inspector x→right | Rail x | Pill popover x→right | Overlap |
|---|---|---|---|---|---|
| 1920×1080 | pinned | 1032→1632 | 1648 | 762→1082 | none |
| 1440×900 | pinned | 552→1152 (was 824→**1424**) | 1168 | 762→1082 | none (was 256 px under rail) |
| 1440×900 | unpinned (overlay) | 824→1424 | off-canvas | 762→1082 | none |

Esc closes the inspector and focus returns to the opener (existing `taskOpener` behavior, unchanged).

## C2 · #5 — one compact toolbar row — FIXED, OWNER VISUAL PENDING

The context pills moved **inside** the Mission header, between navigation and commands. CSS `order` keeps commands last, so the row reads tabs · pills · commands. Navigation and commands still share the `<header>` parent, so `mission-control-polish` still passes. At 1920×1080 the toolbar is **one 37 px row** (was two rows, 86 px). In a narrow centre (1440 pinned) the commands wrap under the same row rather than forming a second fixed bar.

## C2 · #6 — redundant status and slabs — FIXED, OWNER VISUAL PENDING

- **One pill per fact.** A verification-blocked stopped job showed three pills: "Owner review locked…" (open by default over the result card), "1 blocked", and "Needs your attention" (repeating the blocked task). It now shows one pill, **"1 blocked · review locked"**. Its popover holds the unchanged `OwnerReviewLockedPanel` (`data-review-locked`) above the unchanged blocker actions. It does not open by default. "Needs your attention" now lists only what Blocked does not cover (results ready for review, pending write/memory approvals); in that case it still appears (tested). The locked pill keeps its own chip only when Blocked is hidden.
- **Goal.** Once a job has executed, the goal is a one-line `<details>` with the same editable field inside. Before execution it stays open, because planning reads it.
- **Readiness text.** The first reason stays visible; the remaining reasons are behind "N more reasons", with every reason kept.

## C3 · #7 — artifact control hierarchy — VERIFIED IN BROWSER, OWNER VISUAL PENDING (no change)

The browser shows the v6.8.3.1 hierarchy is already as requested: **Open artifact** (primary), Request revision, then compact Inspect files / Verification / Lineage. No Accept is offered while the native gate fails. No deficiency was demonstrated, so the card is unchanged.

## Classification defect found while verifying (#2-related) — FIXED

At the repair ceiling, `hubRepair.requestScopedRepair` blocks the task with `failureClass:'verification'` and the note "Repair ceiling reached (2/2)…", but persisted no `blockerClass`. `classifyBlocker`'s text fallback matched `/ceiling/` and labelled it **"Spend ceiling"**, offering "Review spend ceiling" (`c-blocked-pill-open-*.png`, before the fix). The owner's retained Tesseract job (2/2 repairs) is exactly this shape.
- The ceiling path now persists `blockerClass:'verification'`.
- Saved records without a class use `failureClass:'verification'` before text inference. Real spend halts (`role-budget`, `spend-policy`) are unchanged (tested).

## Tests executed (targeted)

| File / suite | Result |
|---|---|
| `tests/mounted-ui/hub-toolbar-consolidation.tsx` (new) | PASS 4/4 |
| `tests/artifact-contracts/owner-exception-eligibility.tsx` (+ ceiling classification) | PASS 6/6 |
| suite `mounted-ui` (38 files, before the new file) | PASS |
| suite `ui-honesty` (7) · suite `hub-execution` (15) | PASS |
| `causal-repair`, `stabilization-baseline`, `repair-bookkeeping`, `v6821-execution-provenance` | PASS |

No finance file is in this diff.
