# LocAI v6.8.3.2 — Gate E stopped checkpoint

**CANDIDATE / BLOCKED — Gate E incomplete. Do not claim RELEASE.** This checkpoint is stopped for owner review after one unexpected failure in the single full-grid attempt. Do not rerun the full grid until the owner reviews GATEE-01 and directs next steps. No provider calls were made.

## Restore

The self-contained bundle includes the full repository history. Restore the stopped checkpoint with:

```sh
git clone LocAI-studio_v6.8.3.2-final.bundle LocAI
cd LocAI
git checkout v6.8.3.2-gateE-stopped
npm ci --no-audit --no-fund --ignore-scripts
```

Restore ref: `v6.8.3.2-gateE-stopped`. Frozen code candidate graded by the partial run: `d9c3d771aba1a5339dbdd75c206571bb15806260`. The checkpoint adds only the report, captured run evidence and release-state docs; no source-code change was made after the graded commit.

## Failure requiring review

The run executed 179 test files before stopping: 178 PASS and one FAIL. `tests/mounted-ui/draft-header-pill.tsx` expected a Hub draft with a goal and default crew to be ready but observed `blocked`. Root cause is not established. The summary, per-file timings, results stream and all completed per-test logs are retained in `docs/qualification/v6.8.3.2/gate-e-stop/attempt-1/`; the report is `docs/qualification/v6.8.3.2/final-report.md`. The runner summary is deliberately `complete: false`. No retry occurred.

The manifest contains 17 blocking suites; three were not reached (`benchmark-canaries`, `live-session`, `bench-integrity`), and five remaining mounted-ui tests were not reached. Inherited HX-502 remains OPEN because the complete grid did not finish. `BUILD_STATE.md` and `V6_8_3_2_ISSUE_STATUS.md` preserve the blocked state.

## Work and gates retained

The baseline, Gates A–D, Gate C Batch correction, Gate D targeted evidence and frozen plan are preserved. The candidate version is 6.8.3.2. Pre-freeze checks passed: version consistency, typecheck, production build, Bench integrity 14/14 and updated Releases app-root 1/1. The one full-grid attempt contains PASS evidence for the Batch lifecycle, Batch offer and mounted Hub Batch work deterministic tests; this does not prove provider-live eligibility, paid operation or savings.

Browser geometry, owner acceptance, provider-live checks, paid cache/Batch checks, GEM-01c, and inherited owner issues remain pending. No in-app Release Bench promotion was performed. Consult `docs/V6_8_3_2_OWNER_SMOKE.md` for owner procedures and `docs/V6_8_3_2_ISSUE_STATUS.md` for current issue state.
