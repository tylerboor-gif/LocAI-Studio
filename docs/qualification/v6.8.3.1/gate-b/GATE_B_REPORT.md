# Gate B — targeted qualification (deterministic; owner checks separate)

| Seam | Result |
|---|---|
| hub-execution gate-b-lifecycle (new) | 5/5 |
| artifact-contracts causal-repair · repair-bookkeeping · owner-verification-exceptions | 7/7 · 4/4 · 4/4 |
| model-discovery qualification-drafts | 3/3 |
| mounted-ui hub-product-truth · mission-control-composition · mission-control-polish · stabilization-controls · app-root · tai-companion | 5/5 · 9/9 · 5/5 · 3/3 · 17/17 · 13/13 |
| ui-honesty mission-surfaces · lifecycle-actions | 4/4 · 5/5 |
| hub-execution owner-revision-reconciliation · structured-protocol-boundary · planner-routing decisioning-provenance · recovery-review owner-decision · artifact-runtime website-preview | 2/2 · 9/9 · 5/5 · 7/7 · 8/8 |
| typecheck · build · PostCSS warnings | 0 · 0 · 0 |

First batch run (raw in `batch-first-run.txt`) caught two issues, both fixed before this checkpoint: (1) a real environment fault in the new focus-return code (`instanceof HTMLElement` outside a browser) — replaced by capability checks; (2) `app-root` expected an editor where NM-04 now correctly shows the compact receipt for Hub — the test now verifies the receipt and opens the editor in one click.
Not closed in Gate B (dispositions in the issue register): C-01 (owner Tesseract, O-04), C-02 categories (Gate C), C-06 (no samples), C-07 (provider-live), D-02/D-03 (Gate C).
