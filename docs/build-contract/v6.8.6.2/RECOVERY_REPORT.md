# v6.8.6.2 — Surgical Qualification Recovery Report

**Status: corrective candidate for owner review. The original qualification result remains FAIL. This is not a new full-grid PASS.**

## Identity
| Item | Value |
|---|---|
| Qualifier record R | `5cfa60e9ee3ae731b8f56e3f17190e27e63839fb` (corrective branch created from exactly R; F is an ancestor of R) |
| Frozen product source F | `d546d0785497c2d4c81a60356770d3e60a8b28fb` — product code unchanged |
| Original run | https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41471731249 — 375 executed, 373 PASS, 2 FAILED, 0 reused/skipped/unknown (preserved, unmodified) |
| Corrective checkpoint | `08401f858ae2cab4c6f1b0e31a00724bb7222e8e` on `claude/v6.8.6.2-surgical-recovery` |
| Focused CI run | https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41479567484 — success |
| `main` HEAD at comparison | `9b8a9643492b431c66de9007ca4267ce62980393` = merge-base; branch is 0 behind `main` |

## Original failures, causes, changes
**1. `tests/mounted-ui/workspace-recovery.tsx`** (`project_completion_warning_not_thinking`: expected `Completed CSV summary`, saw `Answering…`; then `contextual_navigation_roundtrip`: `0 !== 1`)
- Cause (test harness): a fixed 40 ms `settle()` was used as a proxy for "send finished", so a slow runner asserted mid-flight. The failing assertion skipped the inline `root.unmount()`, leaving a mounted tree and shared store/`window` state alive. The second failure is consistent with that contamination (a stale mounted `WorkspaceParentNav` and shared project store), but it is inferred, not independently reproduced: neither failure reproduced locally (both tests passed on the original code on a faster machine).
- Change: bounded condition-based `waitFor` (8 s cap, labeled timeout error) replaces `settle()` at the send-completion, mount, create-project and create-child points; `try/finally` guarantees unmount in both tests, and navigation restores `window.prompt/confirm`. All behavioral assertions and claim IDs are unchanged.

**2. `tests/live-session/v6861-dev-startup.ts`** (`success` scenario: aborted 5 s status request; `failed-report`, `rejected-build` passed)
- Failing phase (from the archived timing): after launcher/Vite readiness had been observed, at the `GET /tai/native/status` request (5 s `AbortSignal` fired). Run time was 11.9 s total.
- Root cause: **not demonstrated.** I could not reproduce it locally, including with 8 CPU-bound competitors on 4 cores (3.5–4.5 s runs). I traced the route: it is a synchronous `status()` (cached `git` identity, filesystem checks) behind `await taiReady`; nothing in the temp-root test path was shown to block. A stall on the first request on a loaded 2-core runner while Vite starts is plausible but unproven. No production defect is established, and none was changed.
- Change (harness only; real npm/Vite/launcher integration retained, no mock, no global timeout raised): per-phase timeline (launcher listening, TAI import, build, native done, Vite ready, status response) and a bounded retry of the status request (each attempt keeps the 5 s budget, 20 s overall deadline). A dead route still fails, and failure now names the phase with the attempt log and timeline. Every run logs its attempts, so a retry-dependent pass is visible rather than silent.

## Focused evidence (fresh, `--no-cache`, no reuse, individual files, GitHub-hosted ubuntu-24.04, Node 24)
- `npm run typecheck`: pass.
- `workspace-recovery.tsx`: EXECUTED 1, PASS 1, REUSED 0 (run 730 ms).
- `v6861-dev-startup.ts`: EXECUTED 1, PASS 1, REUSED 0 (run 13.2 s; 3.5 s locally). All three scenarios passed.
- Local: both files pass, tsc clean.
- Limitation: the job log does not show whether the status retry was exercised; the attempt/timeline line is in the uploaded artifact `v6862-surgical-recovery-41479567484`.
- No dependent tests were added: the changes touch test files only, with no production seam. No paid/model-live tests, no `--full`, original workflow not re-run.

## Reused historical evidence and limits
- The original 373 passes are historical evidence at R and are **not** re-earned here. Because only test files and a new workflow changed relative to F's product source, they are carried as-is, but there is no new complete grid.
- Both targeted files passing once on CI does not prove flake-freedom; `dev-startup` in particular has an undemonstrated cause.

## Recommendation (owner decides)
Accept a qualification exception for the two files: original FAIL stays on record; v6.8.6.2 is promoted as a development baseline on the strength of 373 historical passes plus the two focused fresh passes. If you want more confidence in `dev-startup`, the smallest expansion is running that one file 3–5 times on CI and reading the attempt logs. No full-grid rerun is justified.

## Carried forward, not closed or expanded
Gate S owner acceptance; Gate H closure; KNOWN-DATE-01 (owner-deferred); real shortcut, paid Batch, day-use and native smoke items. v6.8.6.3 is untouched.

## Remaining risk
`dev-startup` root cause unproven (possible runner-load stall, possible latent launcher latency); waitFor timeouts could mask slow regressions up to 8 s; contamination explanation for the second failure is inferred.

## PR/CI safety
No workflow in the repo has a `pull_request` trigger. The new focused workflow triggers only on a push to the recovery branch that touches its own file, so opening the PR starts no grid.
