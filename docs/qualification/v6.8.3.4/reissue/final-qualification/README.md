# v6.8.3.4 terminal qualification — FAILED

**Disposition: CANDIDATE / BLOCKED · NOT RELEASED.** The single uncached full release grid ran on exact clean source eb3a2865a83ca6ea5f27b9e060132318997ecbac (tree edac5467026ad0190051b54e4b90421346532fee) and completed with **223 executed / 222 passed / 1 failed / 0 reused / 0 skipped / 0 unknown / 0 not run**. Exit code 1. The previous 223/220/3 receipt at 5ce1cb3ef1b3f43e5b3e478712fc11ee11d8d203 is preserved separately and unchanged.

## Exact blocker

tests/bench-integrity/plan-intent.ts failed v67.closure.suite_intent_matches_the_tests (exit 1, assertion, 133 ms). It reports that tests/mounted-ui/conversation-navigation.tsx emits the proof claim conversation.tools.shared_disclosure, but the permanent test/declaration table does not declare that claim. The assertion says the declaration table and tests must agree in both directions. This is a claim-inventory integrity failure introduced by the newly added test proof metadata; it did not indicate a failed Haiku tool transport or UI assertion. The needed declaration-table maintenance was not performed in this qualification phase. Owner/planner should assign the minimal declaration correction to an engineering model; after that, authorize a new qualification against a new SHA.

The 222 passing results are valid evidence for this exact source and are individually recorded; they do not qualify the complete release. No fix or retry followed.

## Run provenance

- Started: 2026-10-13T18:39:47.377Z; finished: 2026-10-13T18:46:03.444Z UTC; runner wall time 375779 ms.
- Environment: Node v24.19.0, npm 11.9.0, Linux x64, nested Node probe OK; runner tqe-1, esbuild 0.28.2.
- Exact command: LOCAI_QUALIFICATION_ARTIFACT_DIR=/tmp/locai-v634-finalqual/generated node scripts/run-suites.mjs --release current --full --no-cache --report --report-dir /tmp/locai-v634-finalqual/grid.
- Full uncached mode; no pass reuse, no skipped/not-run tests, no safety stop. Per-test compile/run timing, CPU/resource observations and individual logs are in grid/timing.json, grid/results.ndjson, and grid/logs/.
- summary.json records 17 release-blocking suites, 223 test files, dirty:false, source SHA, source tree hash, environment, command, timing, and complete counts.
- check:version, typecheck, and production build each exited 0 on the same source. Their complete logs and exit codes are preserved here.
- Checkout was clean before tests and clean afterward. Temporary runner output, timestamps, TQE reports and generated model/pricing reports stayed outside the checkout while it ran. Original economic snapshot SHA-256: d1edb5af09de2ef563ec1247901d7cc6e14937a5c7592f18be60efd3b3fb1757.
- No provider call, paid smoke, application/test/source correction, or retry occurred during qualification.

See grid/ for immutable runner output and archive-sha256.json for integrity hashes over the archived evidence files (the checksum file excludes itself).
