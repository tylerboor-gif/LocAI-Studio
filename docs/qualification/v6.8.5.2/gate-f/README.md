# v6.8.5.2 Gate F impact-scoped qualification

This directory records the exact current-release execution inventory and Gate F receipts. The 6.8.5.2 release manifest continues to require all 17 permanent suite identities.

## Final checkpoint — owner accepted; integrated development baseline

Candidate `267345c947a91d51a068212f29f6060e07316d97` (tree `387c0e4caf9698ca8f87c533f52b3025d23ded46`) contains only the three authorized mounted-UI test corrections. On that clean committed source, all three corrected files passed uncached. The 111 previously tree-scoped PASS files invalidated by the new source tree were re-executed and passed; 194 bundle-scoped PASS receipts remain valid because their inputs, lockfile, environment and runner were unchanged. The reconciled 17-suite inventory is **308/308 PASS** (114 fresh executions + 194 input-valid carried receipts), with 0 unresolved current files. This is an impact-scoped reconciliation, **not a single complete full-grid run**. The owner accepted this result and validated documentation checkpoint `1c9060c7d253ecbc308909da84efe94025ed9c2c` was fast-forwarded to `main`, then followed by documentation-only closeout. The final closeout documentation is recorded separately; no release tag or official RELEASE disposition is claimed.

The [final mounted-UI recovery report](FINAL-MOUNTED-UI-RECONCILIATION-20261023.md) and [file-level inventory](FINAL-RECONCILIATION-20261023.json) preserve suite and per-file provenance. Final owner-delivery archive: `final-v6852-gate-f-complete-20261023.tar.gz`, SHA-256 `1846ed8eba19d42edb82e87cd6acc23b05c38c685238c7b007fff198b388e8cd`; outer digest and internal `SHA256SUMS` are verified. The archive retains the earlier reconciliation archive (`fb98beef55e5743e81a048f0ab3aa80b475a261922132a4a21c0ecc84abf43d2`), prior failure evidence and every per-file receipt. The previous archive and failures remain unchanged.

## Previous recovery status (preserved before mounted-UI corrections)

The initial bounded campaign is preserved as incomplete: 102/308 current files executed, 99 PASS / 3 FAIL / 206 NOT RUN, zero reused/skipped/unknown. A recovery campaign on `0f30007b7482228a7ee3a0916aa02438073c6853` then executed 260 files (257 PASS / 3 FAIL), with 48 applicable bundle-scoped PASS receipts carried forward. The three original failures passed their corrected checks, but the campaign found three new mounted-UI failures; the candidate remains blocked and unqualified. The two historical checks remain closed and are not current PASS results. See the [three-failure RCA](RECOVERY-THREE-FAILURES.md), [resumed-run report](RECOVERY-RUN-20261023.md), and reconciled [recovery inventory](RECOVERY_INVENTORY.json). Full reports, logs and checksums are preserved externally and do not overwrite the original attempt.

## Historical handoff checks

The two `v6842-*-engineering-handoff.ts` files are closed for this release under the owner's policy for previously qualified historical checks. The exact files are unchanged from qualified v6.8.5.1 source `369e2685ccb26a1496aad0306d8410f8ff8d94cd`; that release's 17-suite report recorded both as PASS with uncached execution. Their original log hashes and the full-grid aggregate checksum are in `TEST_SELECTION_INVENTORY.json`.

Their disposition for v6.8.5.2 is **HISTORICAL CLOSED / NOT EXECUTED FOR 6.8.5.2**. The prior rows remain historical per-file evidence only: they are not counted as new PASS results, they do not certify v6.8.4.2 as a fully qualified release, and they are not represented as independently qualified historical coverage for v6.8.5.2. The source files, older manifests, and original receipts are preserved byte-for-byte.

This retirement is limited to release execution selection. The files remain discoverable in the permanent `bench-integrity` folder, and all 17 suite identities still block. `run-suites.mjs` selects suite files using its existing positional filename filters; Gate F passes every current `bench-integrity` file except those two explicit paths. No runner, assertion, claim, or historical record was changed for this exclusion.

## Impact scope

The version authorities (`package.json`, `package-lock.json`) and the current release manifest (`src/utils/bench/suites.ts`) are all broad triggers in `scripts/test-impact.mjs`. Therefore every other executable file remains required, whether or not it is a new regression. `TEST_SELECTION_INVENTORY.json` gives one row per executable file and labels the 308 current-impact selections `PENDING` until their final committed-source reports exist. A final inventory must replace those pending states with actual `EXECUTED PASS`, `FAILED`, `UNKNOWN`, or `NOT RUN` outcomes; no missing receipt may be inferred as PASS.

The qualification uses the established bounded-parallel campaign with three concurrently active suite runners. A runner failure prevents dispatch of any additional suite work. Each suite writes a separate raw report and stdout/stderr/exit receipt outside the source checkout.
