# Final frozen-candidate qualification stop

- Candidate: `8e3942d35f7d4ea6878759dd9bb9cf2d2bd985d4` (`v6.8.3.2-gateE-candidate3`)
- Tree fingerprint: `24516ba62e9f4ccd4a0b2260c0c4449da6477792d54029a5652b41ed3c0c5dfe`
- Command: `node scripts/run-suites.mjs --release current --full --no-cache --report --report-dir /tmp/v6832-final-grid-candidate3`
- Started: `2026-10-11T19:30:52.143Z`
- Stopped: manually interrupted (exit 130) after 121 tests: 119 PASS, 2 FAIL, 0 UNKNOWN

Failures observed:

1. `tests/storage-integrity/repository-intelligence.ts`: nested `repo-intel` process produced empty stdout; the test failed parsing it (`Unexpected end of JSON input`).
2. `tests/storage-integrity/source-production-contract.ts`: `spawnSync` of the Node executable failed with `EPERM`.

Both tests passed in Gate E attempt-1. The final run was stopped after these failures; later suites and tests are unqualified. No retry was made. Raw `summary.json`, `timing.json`, `results.ndjson`, and all per-test logs are preserved alongside this note.
