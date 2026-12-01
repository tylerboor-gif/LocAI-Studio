# Gate E: the three blocks (session 4)

Built on Linux with tests. Not verified on Ty's Mac. Code: `3bd26848`. Tests: `f754bae4`. Kickoff: [SESSION_4](SESSION_4.md).

Quick lane for Gate E (test owner, at `3bd26848` plus its 8 test files, `--base 591864f7 --no-budget`): PASS, 112 files, 6 milestone or held files touched. Sandbox CI on the session's tip: pending (see [GATE_GH](GATE_GH.md)).

## E1. The remote file limit no longer gates the CI Mac lane

The fault: `approveBuild` refused an over-cap pack on every lane. The CI Mac lane sends no pack. It pushes only the change, as commits to `locai/job-<id>`.

The fix, in one place: `sheetApproveBlock` in `hubBuild.ts`. The sheet's Approve button and `approveBuild` both use it.
- On the CI lane the pack is not read and the cap does not apply.
- The sheet says what the lane pushes (`sheetLines.pack`, `[data-build-push-line]`).
- The folder list there only sets what a checkpoint may change (`HubPackList` with `purpose="change"`). `allowedPaths` stays Ty's to set.

A fourth block, found while reading: the Approve button was disabled whenever no checks were chosen. The CI lane always has none. So Approve could never be pressed on the default lane.

**Why `build-0` did not catch it.** `build-0` calls the publisher's `authorize` directly, with `allowedPaths` of `['src/']`. It never goes through the page's sheet or `approveBuild`. So neither the pack cap check nor the button rule was on its path. It also stops at the dialog.

## E2. The completeness suite no longer needs Neon unwired

- `completenessProblems(world)` in `modelIntegration.ts` is the one rule.
- The suite runs it on the real roster.
- A permanent fixture, `gemini-4-unwired-fixture` (the same 15 gaps as bare Neon), replaces the real Neon in the missing-state cases. No job will integrate it.
- Explicit gap lists feed `acceptanceLines`, `gapSentence` and `registriesFor`.
- Carbon and Hydrogen: the case asserts the gap tracks the disagreement. It is true before and after a fix.
- Proof: before world gives `[]`; after world gives `[]`; after with one wire-up left out gives a problem. Real evidence is checked with Terra.
- Two more traps of the same kind, found and fixed: `tests/mounted-ui/v6872-new-models.tsx:157` and `tests/live-session/v688-gate-a-analyst.ts:297-303`.

## E3. The closing probe accepts the documented success

- The probe asks for a repository job (any), not "from a ticket" (`repositoryJob`; `fromTicket` only with an issue).
- The expected head comes from the grant (`grantBranchKey`). Ticket jobs are also matched by pattern.
- The draft records the commit it was opened at (`pr.sha`).
- A merged PR passes only when it matches the recorded draft by number (the lookup), head, target and the checked commit (`MERGED_AS_RECORDED`).
- An "Integrate with the Hub" job records its model (`job.build.integrates`, passed brief to box to start). The probe then needs zero gaps and Proven after merge (`MERGED_AS_RECORDED_MODEL_PROVEN`; otherwise `MODEL_STILL_HAS_GAPS` or `MODEL_NOT_PROVEN_IN_INTERACT`).
- Two more probe faults, found and fixed:
  - A CI-lane receipt is a wip push, so it never counted as passed. Now `receiptPassed`: a green CI run.
  - The pack was judged against the cap on the CI lane. Now it is not reported or judged there.
- Codes: `JOB_NOT_FROM_A_TICKET` is now `NOT_A_REPOSITORY_JOB`. `PR_ALREADY_MERGED` is removed.

Known and left alone: a job stopped on a red CI run reads `STOPPED_BEFORE_A_RESULT` in `classifyRun` (the stop is judged first). `remoteChecksFailed` is 1.
