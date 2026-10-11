# Gate E stop checkpoint

This folder preserves the sole full-grid attempt against candidate `d9c3d771aba1a5339dbdd75c206571bb15806260`.

The report summary is intentionally incomplete (`complete: false`). The run executed 179 files (178 PASS, 1 FAIL) and was stopped after `tests/mounted-ui/draft-header-pill.tsx` unexpectedly observed a blocked Hub draft. No retry was made. Three later permanent suites and the remaining mounted-ui files were not reached. See `../final-report.md` for counts and disposition.

`attempt-1/` contains the runner's partial summary, per-file timing rows, results stream, and logs for every test that finished. Its absolute paths refer to the original run environment; the corresponding evidence is retained in this folder.
