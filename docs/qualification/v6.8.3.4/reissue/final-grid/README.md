# Single final surgical-reissue grid — failed evidence

Source `5ce1cb3ef1b3f43e5b3e478712fc11ee11d8d203`; **223 executed / 220 passed / 3 failed / 0 skipped / 0 reused / 0 unknown / 0 not run**. Complete, uncached, process exit 1. The [summary](grid/summary.json), [per-file records](grid/results.ndjson), [console](runner-console.log), all 223 per-file logs, timing, original start marker, preflight logs, generated pricing/census reports and before/after source identity are preserved here. [SHA-256 archive manifest](archive-sha256.json) covers the 239 original archived files; this explanatory README is added afterward.

Run started 2026-10-13T17:35:39.761Z, finished 2026-10-13T17:41:52.811Z. Version/typecheck/build PASS. Runner clean tree; external output paths throughout execution. Post-run comparison: all 972 non-documentation tracked files unchanged, clean checkout. Golden economics and accepted neural/controller files preserved. The original source tree remains accessible at the source commit; evidence commits change documentation only.

Failed files: `tests/mounted-ui/tai-companion.tsx`, `tai-composer.tsx`, `taui-stage.tsx`. See [root causes and separate Haiku compatibility blocker](../FINAL_REPORT.md). No correction, second grid, merge or release followed the failed run. Prior gate receipts are untouched; this failed grid does not qualify a release.

Exact command (outputs external):

```sh
LOCAI_QUALIFICATION_ARTIFACT_DIR=/tmp/locai-v634-reissue-generated node scripts/run-suites.mjs --release current --full --no-cache --report --report-dir /tmp/locai-v634-reissue-final/grid > /tmp/locai-v634-reissue-final/runner-console.log 2>&1
```
