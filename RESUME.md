# LocAI v6.8.3.2 — Gate E stopped checkpoint

**CANDIDATE / BLOCKED — Gate E incomplete. Do not claim RELEASE.** This checkpoint preserves the completed Gate E test-only corrections and records two reproduced environment/process-launch failures.

## Restore

The deliverable full-history bundle contains all repository history. Restore the final checkpoint with:

```sh
git clone LocAI-studio_v6.8.3.2-final.bundle LocAI
cd LocAI
git checkout v6.8.3.2-gateE-final-candidate-blocked
npm ci --no-audit --no-fund --ignore-scripts
```

The source ZIP is a source-only archive of this same checkpoint. Package version remains `6.8.3.2`.

## Qualification status

## Qualification status

Three full-grid attempts and their passed test evidence are preserved under `docs/qualification/v6.8.3.2/gate-e-stop/attempt-1/`, `attempt-2/`, and `attempt-3/`. No attempt completed. The final candidate run stopped at 121 tests (119 pass, 2 fail); the two subprocess failures were each run once in isolation and reproduced. Logs, timing and runner summaries are in `gate-e-stop/isolated-storage-checks/`. Read `docs/qualification/v6.8.3.2/final-report.md` and `docs/qualification/v6.8.3.2/ISSUE_REGISTER.md` before resuming.

## Next authorized work

Investigate and resolve the environment/process-launch failures for `repository-intelligence` and `source-production-contract` without altering production behavior or weakening the tests. Then perform one complete qualification run from a stable environment against a clean, frozen candidate and retain all reports. Do not treat the prior partial grid or the isolated checks as a full pass. If a substantive regression occurs, preserve evidence and stop for review.

Browser geometry, owner acceptance, provider-live compatibility, and paid-discount checks remain pending. No paid calls are authorized by this checkpoint. Do not claim RELEASE until every actual release gate is completed and verified.
