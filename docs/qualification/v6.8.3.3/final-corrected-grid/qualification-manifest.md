# v6.8.3.3 corrected-source qualification attempt

**Result: BLOCKED — this run does not qualify a release.** The complete uncached grid executed once and finished with four assertion failures. No integration or second full run was attempted.

## Frozen source and environment

- Product source commit: `b480ec1c96a3ef895edaaf75c203a42dde0bde08`.
- Commit tree: `c0bda9c811bed3dd495f12c696a1f24213461a02`.
- Isolated detached worktree: `/tmp/locai-final-qualification`.
- The runner recorded `dirty: true` and working-tree content hash `5246211945cbbe74a45f5dd5be291b03651dbb5ead5ae0951899be3efa2731d9`. Before launch, an untracked start-time file had been placed inside the requested report directory; this means the run did not meet the clean-working-tree condition. The product commit and tracked source files remained at the frozen SHA. This run is not represented as a clean-tree qualification.
- Linux x86_64, Node `v24.19.0`, npm `11.9.0`, 5 reported CPUs, esbuild `0.28.2`; runner nested Node check passed. Full details are in `environment.txt` and `summary.json`.
- Lockfile installation: `ONNXRUNTIME_NODE_INSTALL=skip npm ci --no-audit --no-fund --cache /workspace/.npm-cache` — exit 0. This skipped the optional NuGet GPU runtime download; the repository lockfile was used.
- Prechecks: `npm run check:version`, `npm run typecheck`, and `npm run build` all exited 0. Logs are in `prechecks/`.

## Grid command and result

```text
node scripts/run-suites.mjs --release current --full --no-cache --report --report-dir docs/qualification/v6.8.3.3/final-corrected-grid
```

Started `2026-10-12T21:53:34Z`; finished `2026-10-12T21:59:07Z`; runner wall time 332.778 seconds; process exit 1.

**216 executed · 212 passed · 4 failed · 0 reused · 0 skipped · 0 unknown · 0 not run.** All 17 suites completed. Per-suite counts are in `timing.json`; per-file subprocess exit codes and logs are in `results.ndjson` and `logs/`.

| Suite | Executed | Passed | Failed |
|---|---:|---:|---:|
| hub-execution | 15 | 15 | 0 |
| planner-routing | 7 | 7 | 0 |
| provider-wire | 44 | 44 | 0 |
| model-discovery | 5 | 5 | 0 |
| exact-models | 5 | 5 | 0 |
| pricing | 6 | 6 | 0 |
| ui-honesty | 7 | 7 | 0 |
| surface-parity | 20 | 20 | 0 |
| storage-integrity | 6 | 6 | 0 |
| artifact-contracts | 12 | 12 | 0 |
| recovery-review | 8 | 8 | 0 |
| artifact-runtime | 9 | 9 | 0 |
| work-queue | 3 | 3 | 0 |
| mounted-ui | 41 | 39 | 2 |
| benchmark-canaries | 6 | 6 | 0 |
| live-session | 8 | 8 | 0 |
| bench-integrity | 14 | 12 | 2 |

The four failures were:

- `tests/mounted-ui/app-root.tsx`: release-note assertion `current release must show PREVIEW, not promoted` failed. The current release-note text needs review against the owner-accepted Test Lab preview status; production Gallery remains unchanged.
- `tests/mounted-ui/mission-control-composition.tsx`: `v6664.b.review_required_override` failed because the test interaction supplied an object without `.closest()`. This remains unresolved; no test or application code was changed after the failure.
- `tests/bench-integrity/owner-plan-authority.ts`: frozen authority assertions still require owner smokes to be pending. That expectation conflicts with the owner's newer acceptance reported in this session.
- `tests/bench-integrity/v6821-claim-traceability.ts`: historical claim assertion still requires owner smokes to be pending. It likewise conflicts with the newer owner acceptance.

The first two failures need source/test-owner review; the latter two expose stale status expectations relative to the owner's acceptance. No tests were edited to force green, and none of the failures was rerun.

## Side effects and preserved evidence

`docs/qualification/model-census.json` was unchanged (SHA-256 `58c42ad93fb68c69b3fdf464aa12cc3c4965763c67a147321e495add3aa5a9ef`); no generated date-effective pricing was committed. The historical `final-report.md` and its original 216/216 receipts remain untouched and qualify only commit `23d2d4cdb7f9a70a0e1d082b0335be0019e0017e`.

The owner's Tesseract acceptance with verification exceptions, original approximately `$0.31` settlement, Global Ledger outcome, and accepted #19/#36 visuals are recorded as owner decisions. This qualification exercised no provider-live calls and does not constitute provider-live evidence. No source or test changes were made during closeout.

The runner console, full receipts, per-test logs, environment record, and precheck logs are preserved alongside this manifest.
