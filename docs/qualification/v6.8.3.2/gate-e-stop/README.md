# Gate E stop checkpoint

This folder preserves three stopped Gate E grids plus isolated memory diagnostics. `attempt-1/` is the original partial grid against candidate `d9c3d771aba1a5339dbdd75c206571bb15806260`. `attempt-2/` records the original contained-profile OOM against `b591797ff083f2a2a4e0f61484533ce88de91c9e`. `attempt-3/` is the final qualification attempt against candidate `8e3942d35f7d4ea6878759dd9bb9cf2d2bd985d4`.

Attempt 1's report summary is intentionally incomplete (`complete: false`). It executed 179 files (178 PASS, 1 FAIL) and was stopped after `tests/mounted-ui/draft-header-pill.tsx` observed a blocked Hub draft. The cause was a stale first-textarea selector after Gate C added the Batch prompt before the composer. The selector is corrected in the candidate test only; production readiness semantics are unchanged.

Attempt 2 is also incomplete (`complete: false`). It executed 48 files (47 PASS, 1 UNKNOWN) before being stopped for review after `tests/hub-execution/v6821-contained-profile.ts` exhausted the Node heap and terminated with `SIGABRT`. No retry was made. See `../final-report.md` for candidate identity and disposition.

The memory diagnosis and bounded test-only heap correction are recorded in `../final-report.md`; raw isolated receipts live in `memory-diagnostics/`. The affected test passed in isolation at default heap and with the runner's test-specific 3 GiB ceiling. Attempt 3 then passed that test but stopped at 121 files (119 PASS, 2 FAIL) after nested-process failures in `storage-integrity`. Its summary, timing, results and logs are preserved in `attempt-3/`. No complete qualification was achieved.

`attempt-1/` contains the runner's partial summary, per-file timing rows, results stream, and logs for every test that finished. Its absolute paths refer to the original run environment; the corresponding evidence is retained in this folder.
