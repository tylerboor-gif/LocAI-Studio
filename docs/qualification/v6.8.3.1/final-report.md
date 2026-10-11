# LocAI v6.8.3.1 — final qualification report

**Disposition: CANDIDATE / BLOCKED — OWNER-LIVE PENDING. Not RELEASE.** Deterministic builder qualification does not establish live, paid, Mac-native or visual acceptance.

## Graded tree
Full grid run once on the final candidate commit `a24a440` (clean tree), version 6.8.3.1. The shipped source ZIP is `git archive` of the commit that carries this report (it adds only documentation to `a24a440`: this report, its grid logs, the HX-502 issue-register row and the builder ledger — no code or test changes).

| Step | Result |
|---|---|
| Typecheck (`tsc -b`) | exit 0 |
| Version authorities (`check-version`) | 6.8.3.1 consistent |
| Permanent suites (all) | **975 PASS · 1 FAIL** |
| Production build | exit 0 · PostCSS `@import` warnings: 0 |

### The one failure: HX-502 (pre-existing nondeterminism)
`tests/hub-execution/502-complete-job.tsx` → `hub.complete_502-same` timed out waiting for task completion (task ended `blocked`).
- The **same Hub code passed** this test in the earlier grid at `845d66d` (a24a440 changed only docs/test metadata).
- Isolated on `a24a440`: run 1 **1 pass / 2 fail**, run 2 **3 pass / 0 fail** (`final-grid/h502-*.log`).
- Documented since v6.8.3 as failing on the untouched v6.8.2.3 baseline too. Hub left untouched by owner direction. **Not claimed as passing; carried open.**

### Earlier grid at 845d66d (for the record)
973 PASS · 3 FAIL — all three release-metadata pins still describing v6.8.3. Fixed truthfully (BUILD_STATE "CANDIDATE / BLOCKED" with the hashed frozen plan; master docs mention 6.8.3.1; version pins rolled forward) — no truth rule weakened.

## Not established by this report (open / owner-live)
GEM-01c Gemini Search in Compare (DEFERRED—OWNER-APPROVED) · C-01 Tesseract recovery (O-04) · C-06 estimate calibration (UNKNOWN) · C-07 Hosted Shell large builds (PROVIDER-LIVE-PENDING) · D-01 Hub scroll owners (awaiting owner measurements) · LY-02 Laya decision quality (NOT QUALIFIED) · O-01..O-09 · Swift 6 check · paid Grok (only with consent). Full statuses: `docs/V6_8_3_1_ISSUE_STATUS.md`.

## Packaging note
LocAI's `scripts/release-package.mjs` requires a manifest promoted by the in-app Full Release Bench. That promotion was **not** run and is **not** claimed. The deliverable is a clean source distribution produced by `git archive` of the reported commit (no `node_modules`, `dist`, `.locai` or secrets); run `npm ci && npm run dev`.
