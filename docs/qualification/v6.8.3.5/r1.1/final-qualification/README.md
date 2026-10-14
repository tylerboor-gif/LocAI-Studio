# v6.8.3.5 R1.1 — final qualification receipt

**OWNER ACCEPTED / FULL DETERMINISTIC QUALIFICATION PASS / INTEGRATED DEVELOPMENT BASELINE / NOT OFFICIALLY RELEASED.** This is the final v6.8.3.5 R1.1 qualification and integration record. No merge commit, tag, issue closure, or official release was created.

## Qualified source and run

- Branch: `fix/v6.8.3.5-r1.1-surgical-reissue`
- Qualified commit: `6e676298d79c9205ae58414f8877a629c5ef9a4e`
- Git tree: `020c2a7557809039bdb96320a4a678588187a022`
- Version: `6.8.3.5` in `src/types.ts`, `package.json`, and the v6.8.3.5 permanent-suite release manifest.
- Non-documentation source fingerprint: **984** tracked entries (path, Git mode, blob); SHA-256 `44d52770ef8a9eac91211bbe4d08038d2551608dee66a8a07e615cf5d38a3144`. See [source manifest](source-manifest.json).
- Runner: `tqe-1`, Node `v24.19.0`, Linux x64, esbuild `0.28.2`.
- Command: `node scripts/run-suites.mjs --release current --full --no-cache --report --report-dir /tmp/locai-v635-r11-recovery/final-grid/report`.
- Started `2026-10-14T18:15:13.878Z`; finished `2026-10-14T18:21:52.991Z` (UTC); exit code 0.
- **226 executed / 226 passed / 0 failed / 0 reused / 0 skipped / 0 unknown / 0 not run**, across all 17 blocking permanent suites. Four release-specific regressions were declared and included.
- The checkout was clean before execution. The runner recorded `dirty: false`, exact commit/tree identity, full uncached mode, and no stop reason. The test suite regenerated only the current model-census and pricing-coverage documentation artifacts; these are included in the documentation closeout. No application or test source changed during the run.

## Corrective checks

The R1.1 detached TAI fixture now supplies explicit `clientWidth` and `clientHeight` of 640 × 400, matching its mocked viewport while retaining the real adaptive-quality callback assertion. The test passed alone uncached and again in the full grid.

The permanent release-authority test now checks the app version against `package.json` and the matching release manifest, separates current v6.8.3.5 records from historical v6.8.3.3/v6.8.3.4 records, and retains the frozen plan hashes, owner acceptance, historical result, no-false-release, and no-unearned-live-smoke assertions. It passed alone uncached and in the full grid.

`check-version`, TypeScript typecheck, and production build all passed. The build emitted existing non-blocking dynamic-import warnings. No provider calls or paid smoke tests were made; financial authority and historical pricing goldens were unchanged.

## Owner acceptance and known follow-up

The owner accepted the R1.1 corrective visuals on October 14, 2026. Accepted presentation includes the restored mini TAI, mini horizon and exterior lattice, Black point, transparent neural-centered image radial and provider accents, control styling, relocated countdown, and removal of redundant transcript history. Previously accepted full-size Event Horizon, Grok Realtime listening/speaking visualization, gravitational minimize/restore warp, production Gallery radial, and draft-only routing remain accepted.

**Open, nonblocking visual follow-up:** mini TAI animation visibly stutters at elevated volatility. The owner explicitly accepts qualification with this imperfection. It is not fixed and no renderer change was made for it.

## Preserved earlier attempts

Both earlier failures remain byte-for-byte archived under [historical attempts](historical-attempts/):

1. Incomplete attempt: 196 recorded files, 195 passed and 1 failed; runner marked incomplete. Archive SHA-256 `15d881bba8645df647ff3d1b09c1e3baeae7f3ccf21123cfc2d7de085dd03c9a`.
2. Completed failed attempt: 226 executed, 225 passed, 1 failed. The stale `APP_VERSION === '6.8.3.4'` integrity assertion was corrected in the qualified source. Archive SHA-256 `1e9c9ab381f683174278b9e2a0b7d08ab0554e27ef2921e23913a5791c54cb75`.

The new complete runner console, summary, timing, results, and all 226 per-file logs are stored beside this report. `SHA256SUMS` fingerprints every evidence file. The historical archives were copied without alteration. No failed result was rewritten or removed.

## Documentation closeout identity

## Baseline integration and source equivalence

The existing stable branch was verified at `39f0adaca1cbe46b449f664ac75bf8a37579a07e` and integrated by normal fast-forward to `11e40a159e0c8632cb30b9a12b0913b4db79408c` (the qualified branch tip at integration). The qualified source is an ancestor; GitHub branch comparison showed 10 commits ahead / 0 behind before integration. Qualified source commit `6e676298d79c9205ae58414f8877a629c5ef9a4e`, its documentation/evidence tip, and the integrated tree each contain the same 984 tracked non-documentation entries by path, mode, and blob. Their canonical fingerprint matches `source-manifest.json` exactly.

The integration documentation closeout is a separate later commit on `v6.8.3.2`; its SHA is reported in the delivery handoff. It changes documentation and qualification evidence only. The source-equivalence check was repeated after that commit and all 984 entries still match. No application source, tests, scripts, packages, lockfile, financial authority, pricing evidence, or provider transport changed during integration or closeout. No qualification was repeated.

The two earlier failed qualification attempts remain byte-for-byte preserved and checksummed in this archive. The mini TAI elevated-volatility stutter remains open as an owner-accepted, nonblocking visual follow-up; it is not fixed. No issue was closed and no official desktop release was created.
