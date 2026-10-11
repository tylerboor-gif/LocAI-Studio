# v6.8.3.2 Gate E issue register

**Release state (reissue, 2026-10-11): CANDIDATE / BLOCKED — deterministic full grid 211/211 on `32785570` (qualification complete); owner acceptance, provider-live and paid checks PENDING. Not a production RELEASE.**

_Earlier state (Gate E, preserved): CANDIDATE / BLOCKED._

| ID | Status | Finding / evidence | Required disposition |
|---|---|---|---|
| GATEE-01 | RESOLVED | `mounted-ui/draft-header-pill.tsx` selected the Batch textarea instead of the Goal textarea. The fixture now selects the existing Goal placeholder; Hub readiness and financial semantics were preserved. Targeted assertions and earlier grid evidence are retained in `final-report.md` and `gate-e-stop/attempt-1/`. | Preserve the test-only locator correction. |
| GATEE-02 | RESOLVED FOR TEST RUNNER | `v6821-contained-profile.ts` hit the default V8 heap limit in attempt 2. The narrowly scoped 3072 MiB test child cap is below the 8 GiB cgroup limit, recorded in the test fingerprint, and the unchanged test passed in isolation. Production behavior and compatibility assertions were not changed. | Keep the bounded runner setting; no further heap tuning is authorized by this record. |
| GATEE-03a | OPEN — REPRODUCED | `repository-intelligence.ts` failed in attempt 3 and in the one isolated check: nested `repo-intel` execution yielded empty stdout, followed by `Unexpected end of JSON input`. Isolated exit 1; stderr and summary in `gate-e-stop/isolated-storage-checks/repository-intelligence/`. | Resolve process execution/output behavior in a stable test environment, then include it in the next complete qualification. Do not change production behavior to mask the failure. |
| GATEE-03b | OPEN — REPRODUCED | `source-production-contract.ts` failed in attempt 3 and in the one isolated check: Node `spawnSync` / `execFileSync` returned `EPERM`. Isolated exit 1; stderr and summary in `gate-e-stop/isolated-storage-checks/source-production-contract/`. | Resolve process launch permissions/configuration in a stable test environment, then include it in the next complete qualification. Do not weaken the contract test. |
| QUAL-E | OPEN | Three full-grid attempts are preserved, but none completed: attempt 1 stopped at 179 executed (178 pass, 1 outdated-fixture failure); attempt 2 stopped at 48 (47 pass, 1 heap UNKNOWN); attempt 3 stopped at 121 (119 pass, 2 failures). The two final failures reproduced in isolated runs. | One complete qualification run is still required in a stable environment after investigation. Do not describe partial or isolated coverage as a pass. |
| OWNER / LIVE | PENDING | Browser geometry, owner acceptance, provider-live checks, and paid-discount qualification were not performed. | Remain pending until actually verified and separately authorized where paid calls are involved. |

No provider calls, paid calls, production financial admission changes, or readiness semantic changes occurred during the final stabilization check.


## Reissue updates (2026-10-11) — rows above are preserved as history
| ID | Status | Evidence |
|---|---|---|
| HX-502 | **CLOSED** | Root cause: fixed 50 ms sleep raced a delayed successful reply (`gate-c/hx502/report.md`); bounded condition wait; PASS in the frozen reissue grid (`reissue/final-grid/`). Historical failures preserved. |
| GATEE-03a | **PASS in reissue environment** — environmental explanation strongly supported, not universally proven | `repository-intelligence.ts` PASS in `reissue/final-grid/`; prior EPERM/empty-stdout evidence preserved |
| GATEE-03b | **PASS in reissue environment** — same explanation, same caveat | `source-production-contract.ts` PASS in `reissue/final-grid/` |
| QUAL-E | **RESOLVED** | One complete qualification run: 211/211, no stop, no reuse (`reissue/final-grid/summary.json`) |
| RUNNER-STOP | **RESOLVED** | Runner records every independent result; narrow safety stop with NOT RUN; covered by bench-integrity |
| REISSUE-VIS-1..5 (TAI composer, left panel, boundary, HUD; Mission Control Batch) | **Corrected — owner acceptance PENDING** | `reissue/visual/` real Chromium screenshots |
| GITIGNORE | **Hardened** (no tracked file affected, no history rewrite, no remote) | `reissue/GITIGNORE_AUDIT.md` |
| OWNER / LIVE | **PENDING** | Unchanged: browser acceptance, provider-live savings, paid checks need the owner |
