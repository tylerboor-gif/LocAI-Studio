# v6.8.3.3 final-qualification corrective checkpoint

**Owner accepted · candidate / blocked · not released.** This checkpoint starts from PR #42 evidence commit `33d3697055ecb02605f8bdf3f3fa6a63ac0cff86` and owner-accepted product source `b480ec1c96a3ef895edaaf75c203a42dde0bde08`. It addresses only the four failures from the preserved full-grid attempt and documents a clean-tree setup for a separately authorized future grid. No complete grid was run here.

## Root causes and corrections

1. **Release notes (`tests/mounted-ui/app-root.tsx`).** Current copy said `PREVIEW only`, while the existing contract requires `PREVIEW, not promoted`. The release note now says the radial is not promoted, is available in Test Lab only, and leaves production Gallery unchanged. It also records #19/#36 owner visual acceptance as complete while final qualification remains pending.
2. **Mission Control (`tests/mounted-ui/mission-control-composition.tsx`).** The production review override handler takes no event argument and calls `overrideClosingReview(job.id, reason)`, so the test's eventless `onClick()` invocation matches the real callback. The failure came from `ContextChip`'s default-open layout effect: React test-renderer supplies a host ref without DOM `closest()`, and `observeWorkspaceLayout` called that method unguarded. The helper now uses optional method access, matching the existing guard in `workspaceViewport`. Browser `Element` refs still follow the same `.closest('.app-shell')` behavior; no synthetic event was added and no review/financial behavior changed.
3. **Owner-plan authority (`tests/bench-integrity/owner-plan-authority.ts`).** A blanket assertion required `owner smokes pending` and an older exact `Disposition:` string. Those assertions contradicted the recorded owner acceptance. They now require the frozen authority reference, current `OWNER ACCEPTED`, `CANDIDATE / BLOCKED`, `NOT RELEASED`, and the actual 212-pass/4-failure prior qualification record. Existing frozen plan hashes, parser completeness checks, and prohibition against unearned build/live claims remain.
4. **Historical claim traceability (`tests/bench-integrity/v6821-claim-traceability.ts`).** Its final blanket owner-smoke-pending assertion incorrectly applied a historical claim state to the current accepted release. It now requires that historical v6.8.2.1 still has pending/partial claims, preserves the rule that those claims have no passing assertion, and requires current `CANDIDATE / BLOCKED` without a release qualification stamp. Frozen plan IDs and per-claim status validation remain unchanged.

## Clean-tree qualification setup

The prior run's receipts are untouched in `../final-corrected-grid/`. To prevent report files or a start marker from preceding the runner's clean-tree check, the new [setup instructions](../final-corrected-grid-setup.md) place both under `/tmp`. The runner is unchanged. It creates the external report directory after invocation; receipts are copied into the repository only in a separate documentation-only archive after qualification.

## Targeted validation

Final targeted runs used the existing suite runner with `--no-cache` and reports outside the worktree:

| Affected suite files | Result |
|---|---:|
| `tests/mounted-ui/app-root.tsx` | PASS |
| `tests/mounted-ui/mission-control-composition.tsx` | PASS |
| `tests/bench-integrity/owner-plan-authority.ts` | PASS |
| `tests/bench-integrity/v6821-claim-traceability.ts` | PASS |

**Final executions: 4 passed, 0 reused, 0 skipped, 0 failed, 0 unknown, 0 not run.** Full per-file results and logs are under `targeted/mounted-ui/` and `targeted/bench-integrity/`. An earlier focused attempt caught a missing frozen-authority reference in `BUILD_STATE.md`; that source-of-truth reference was restored, and its initial report is preserved under `targeted/initial-bench-integrity/`.

`npm run check:version`, `npm run typecheck`, and `npm run build` passed. The build emitted the repository's existing dynamic-import and large-chunk advisories. No tests outside these four files were run during this corrective closeout.

The previously preserved full grid remains 216 executed / 212 passed / 4 failed on `b480ec1`, marked dirty because of its in-checkout start marker. These targeted results do not qualify the corrected branch and do not replace that report. A new complete grid requires separate owner authorization.

## Scope and disposition

Version remains 6.8.3.3. Application changes are limited to release-note wording and test-host compatibility in popover layout observation. The two bench-integrity changes update current-vs-historical status assertions while retaining frozen claim validation and release blocking. No provider calls, visual reissue, financial/persistence change, production Gallery promotion, issue closure, merge, or release designation occurred. Owner visual approvals, Tesseract verification exceptions and settlement, Global Ledger outcome, prior qualification receipts, and all future-work issues remain preserved.
