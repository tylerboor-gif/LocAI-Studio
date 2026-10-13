# v6.8.3.3 — final qualification report

**Disposition: CANDIDATE / BLOCKED.** Deterministic qualification is complete. Owner visual acceptance, the owner-live retained Tesseract check (#2), Gallery radial preview acceptance (#19) and the optional local model removal are pending. This is not a production RELEASE.

## Graded candidate

| Item | Value |
|---|---|
| Graded source commit | `23d2d4cdb7f9a70a0e1d082b0335be0019e0017e` (clean tree, `dirty: false`) |
| Tree hash | `c960179d033543c4d927ce1d86fc30c08fdb20d54df1b777f8e0abec1daabee3` |
| Input baseline | `v6.8.3.2` @ `fd2564625ba3a11f3251a206ee701732067812c7` |
| Command | `node scripts/run-suites.mjs --release current --full --no-cache --report --report-dir docs/qualification/v6.8.3.3/final-grid` |
| Run | once · 2026-10-12T02:29:54Z → 02:38:57Z · wall 542 s |
| Environment | Linux cloud container · node v22.22.0 · 4 CPU · 15 GB RAM · nested Node ok |
| Result | **EXECUTED 216 · PASS 216** · REUSED 0 · SKIPPED 0 · FAILED 0 · UNKNOWN 0 · NOT RUN 0 · 17 suites · exit 0 |
| Pre-freeze checks | `npm run typecheck` PASS · `npm run build` PASS · `npm run check:version` 6.8.3.3 ✓ |

The count is 216 rather than 211 because of the five new v6.8.3.3 regressions. HX-502 (`502-complete-job.tsx`, known nondeterministic) passed in this grid. Receipts are in `final-grid/` (`summary.json`, `timing.json`, `results.ndjson`, per-file `logs/`, `runner-console.log`). This report and the receipts are a **docs-only follow-up commit** after the graded SHA.

## Scope and safety delta

- Product files changed versus the baseline: 31 under `src/` + `scripts/` (see the PR diff). No broker, pricing, ledger, budget, receipt, Batch or cache file changed. `RoundtableEconomicsPills.tsx` changed only its popover viewport (rail-aware placement).
- No paid provider call. No command on the owner's Mac. Gallery production is unchanged. No TAI image drop (#33).
- Issue dispositions: `docs/V6_8_3_3_ISSUE_STATUS.md`. Per-gate evidence: `gate-a/` … `gate-f/`.

## Side effect noted (not committed)

`tests/exact-models/model-census.ts` regenerates the tracked artifact `docs/qualification/model-census.json` from the existing pricing registry. In this run two rows changed price: `deepseek-v4-pro` 0.15/0.6 → 0.3/1.2 and `glm-5.3-flash` 0.66/1.98 → 1.32/3.96 per M tok. No pricing source changed in this build, so this is the registry's date-effective schedule on 2026-10-12, not a v6.8.3.3 change. The file was restored to its committed content; the owner can decide separately whether to refresh it.
