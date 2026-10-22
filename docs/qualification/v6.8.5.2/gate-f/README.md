# v6.8.5.2 Gate F impact-scoped qualification

This directory records the exact current-release execution inventory and Gate F receipts. The 6.8.5.2 release manifest continues to require all 17 permanent suite identities.

## Historical handoff checks

The two `v6842-*-engineering-handoff.ts` files are closed for this release under the owner's policy for previously qualified historical checks. The exact files are unchanged from qualified v6.8.5.1 source `369e2685ccb26a1496aad0306d8410f8ff8d94cd`; that release's 17-suite report recorded both as PASS with uncached execution. Their original log hashes and the full-grid aggregate checksum are in `TEST_SELECTION_INVENTORY.json`.

Their disposition for v6.8.5.2 is **HISTORICAL CLOSED / NOT EXECUTED FOR 6.8.5.2**. The prior rows remain historical per-file evidence only: they are not counted as new PASS results, they do not certify v6.8.4.2 as a fully qualified release, and they are not represented as independently qualified historical coverage for v6.8.5.2. The source files, older manifests, and original receipts are preserved byte-for-byte.

This retirement is limited to release execution selection. The files remain discoverable in the permanent `bench-integrity` folder, and all 17 suite identities still block. `run-suites.mjs` selects suite files using its existing positional filename filters; Gate F passes every current `bench-integrity` file except those two explicit paths. No runner, assertion, claim, or historical record was changed for this exclusion.

## Impact scope

The version authorities (`package.json`, `package-lock.json`) and the current release manifest (`src/utils/bench/suites.ts`) are all broad triggers in `scripts/test-impact.mjs`. Therefore every other executable file remains required, whether or not it is a new regression. `TEST_SELECTION_INVENTORY.json` gives one row per executable file and labels the 308 current-impact selections `PENDING` until their final committed-source reports exist. A final inventory must replace those pending states with actual `EXECUTED PASS`, `FAILED`, `UNKNOWN`, or `NOT RUN` outcomes; no missing receipt may be inferred as PASS.

The qualification uses the established bounded-parallel campaign with three concurrently active suite runners. A runner failure prevents dispatch of any additional suite work. Each suite writes a separate raw report and stdout/stderr/exit receipt outside the source checkout.
