# Grid modernization: RESUME

Branch `claude/grid-modernization`, from `main` `2cb96156` (v6.8.7.3). Runs in parallel with the v6.8.7.4 close and
touches no file that branch changed. Ty merges v6.8.7.4 first, then this branch, then starts the grid on `main`.

**Status:** in progress (not ready to run).

## The runs, one cause each

Read with `node scripts/grid-diagnose.mjs --run <id>` (or a log saved with `gh run view <id> --log`).

| Run | What | Cause | Kind |
|---|---|---|---|
| 43734884754 | Milestone grid attempt 1 (`main` `25e25e69`, sandbox) | pip had no ready-made Pillow wheel for Python 3.15 and tried to compile it. Nothing was tested. | Environment (fixed in v6.8.7.3) |
| 43738723676 | Milestone grid attempt 2 (`61ed832a`, sandbox) | Native preflight: the screen-geometry simulation did not compile. That build's preflight dropped the compiler output, so this log alone cannot say why. | (see the next row) |
| 43740736827, 43743421101 | Screen-geometry diagnostic (`f6baa6e6`, `main` `2cb96156`, sandbox) | Swift 6.4.2 rejects `tests/support/screen-geometry/scenarios.swift` lines 23–24: `error: argument passed to call that takes no arguments` at each `CGRect(x:y:width:height:)` written inside an array literal. No error in the product file `ScreenGeometry.swift`. | Test code |

**There is no third milestone-grid run.** `gh run list --workflow milestone-full-grid.yml` ends at attempt 2. The run
that "failed differently" after attempt 2 is the screen-geometry diagnostic (above), which fired on the push and on the
merge to `main`; it was the first log to carry the compiler's own error.
