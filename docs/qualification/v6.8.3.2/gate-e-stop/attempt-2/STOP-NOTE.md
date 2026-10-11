# Corrected-candidate qualification stop

- Candidate: `b591797ff083f2a2a4e0f61484533ce88de91c9e` (`v6.8.3.2-gateE-candidate2`)
- Full-grid command: `node scripts/run-suites.mjs --release current --full --no-cache --report --report-dir /tmp/v6832-final-grid-candidate2`
- Runner start: `2026-10-11T19:07:58.305Z`
- Frozen tree fingerprint: `5f6c746d5d4d86c14668e6bfac0f0c74ae423e57f66af02d6d17d48d8d2fde86`
- Interrupted at 48 executed: 47 PASS, 0 FAIL, 1 UNKNOWN
- Stop reason: `tests/hub-execution/v6821-contained-profile.ts` terminated after 82.7 seconds with `SIGABRT`.

The runner's `timing.json` and `results.ndjson` contain the raw failure excerpt:

```text
FATAL ERROR: Ineffective mark-compacts near heap limit Allocation failed - JavaScript heap out of memory
[bench] tests/hub-execution/v6821-contained-profile.ts was terminated by signal SIGABRT (no assertion reported)
```

The OOM was near 2,027 MB heap use. The test was not retried. The runner was interrupted before the release manifest completed, so `summary.json` correctly records `complete: false` and no `done.json` exists. Remaining suites are unqualified.
