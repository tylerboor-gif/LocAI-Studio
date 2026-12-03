# Gate R: a red CI run is repaired from what CI said (session 2)

**Gate R: built, CI green: run 47012499138 on `0bb1e0b6`.** Nothing here is verified on Ty's Mac. Kickoff: [SESSION_2](SESSION_2.md). Previous gate: [GATE_L](GATE_L.md). Base: Gate 0's commit `4e2e3d82`.

**Job `job_mx6nj1lw_072l` cannot finish (R5).** Not because its target branch moved: the publisher's draft step computes the merge base against the target and allows a moved target. The reason is the publishing grant. It lasts at most 24 hours (`hubBuild`: `Math.min(24, sheet.hours)`) from Go on 12-02. The publisher refuses a push without a live grant (`NO_GRANT`) and refuses a new grant while the job's branch already exists on GitHub (`JOB_BRANCH_EXISTS`). Ty runs a fresh Gemini 4 Neon job. Nothing touched that job or its branch.

## Gate 0 (commit `4e2e3d82`)

Its CI run 47004987653 was red, for two reasons. Both fixes went up with Gate R.

1. `scripts/quick-lane.test.mjs`, "a changed script runs the node tests that import it": the recorded Mac timings put the selection over the 240 s budget. Fixed: the test plans with no time budget (it tests selection, not time).
2. `tests/work-queue/v6884-session5-build-1.ts` was red since Gate L and unseen, because the lane never selected it. Cause: `hubCiLane.ciVerifyCodeChange` did `await import('./hub')`, which bundled the whole engine into probe build-1's esbuild build, and that failed on `pdfjs-dist/build/pdf.worker.mjs?url`. Fixed: the import is gone; the caller passes the wait.

The lane timings in `scripts/quick-lane-data.json` are now from run 47004987653 (85 files).

Gate 0 built:
- the focus run: sandbox-ci by hand with a `focus` input; the receipt is marked FOCUS RUN and is never a gate's green nor a job's CI evidence;
- lane timings logged per file and read back (`scripts/quick-lane-timings.mjs`);
- the typecheck receipt names up to 40 errors;
- rule 20, rewritten.

Carried to the next session: the two slowest tests (`tests/recovery-review/owner-decision.tsx`, `tests/surface-parity/gemini-surfaces-projects-ledger.tsx`) were not worked on.

## R1. The repair is given the failing checks, in CI's words

- `hubCiLane.ts`: `CiCheckRow.detail` carries the receipt row's detail map. `ciFailures(run)` lists the failed checks and the checks that did not run because an earlier stage stopped. `ciFailureText` writes them: "Failed on your CI Mac (run N, commit X)", each check with its file, line and message, then "Did not run, because X failed first". Up to 40 errors per check. The log tail is used only when there is no receipt.
- `hubCodeJob.ts`: `CodeChangeRecord.ciFailures`; `ciRepairEvidence` writes the CI-lane repair prompt: CI's failure text, the diff of the files the checks name (capped at 30,000 characters), the other changed files by name only, and that CI on the next push is the check. It does not offer `workspace_run_check`.
- `hubRepair.ts` uses it when the change has failed checks. `hub.ts` stores `ciFailures` on the change, and the `recordCiRun` event text carries the same failure text.
- The thread and the "blocked" popover show the same words (`BlockerInfo.ciSaid`, rendered in `<pre data-ci-said>`).
- Rehearsal case in `v6885-gate-l-rehearsal.ts`: an unused import goes red on typecheck and is green after one repair, with the scripted writer editing only the line the prompt names. It fails on `2fabf68c` ("the receipt row kept CI's line, whole").

## R2. Repair state

- **Cause found.** `planFingerprint` includes `settings.maxRepairs`. Raising Repairs after Go moved the fingerprint, the approval stopped matching, `canContinueJob` went false, and the queued repair never ran. Fixed in `updateJobLimit`: when the approved fingerprint matched before the change, it is rebased after it. A repair helper also copied the old `maxRepairs`; `repairCeiling` now ignores the copy.
- `continueProblem(jobId)` says why a job cannot continue; `canContinueJob` is `continueProblem(...) === null`.
- A queued repair is not a used one: the card counts used repairs only, and says "Repair N of M is queued and has not run yet". `requestScopedRepair` returns the repair already queued for the lineage and supersedes helpers blocked at "Repair ceiling reached".
- At the limit the stop offers "Allow one more repair" (`hubStops.ts`, `hubCommands.ts`, a button with `data-decision="allow-more"`). Repairs can be set up to 5.
- A repair is estimated from what the job's earlier repairs cost ("est $X (earlier repairs)").
- A delivered owner note's title says where it went: "opened “task”" or "read during “task”".

## R3. What the screen says

- While the Hub repairs on its own the header says "Repairing on its own · repair g of m of “title”", not "Needs you".
- The thread's link labels say what they open (draft pull request, CI run).
- The seat row in the limits says "(follows the spend limit)" before Go.
- A revision raised by `updateCodeChange` emits `artifact.revision-created`.

## R4. Tools per turn

Each turn records the tools offered and used (`task.turnTools`, last 24). The ledger row has "Tools offered this turn", the task card lists them (`data-turn-tools`), and the diagnostics export carries `turnTools` and `writerTurns`.

## R5. The job that cannot finish

`publishingEnded(job, now)` returns, when the job has pushed and its grant has ended: "This job cannot finish: its publishing grant ended at … and its branch locai/job-job_mx6nj1lw_072l already exists on GitHub, so nothing more can be pushed to it. Start a fresh job." It is shown on reopening, on the decision card, at the stop and when "Repair again" is pressed, before any paid turn. Used by `continueProblem`, `verificationDecision`, `stopOf`, `queueRepairAndRun`, `moreRepairs` and `recoverBuild`.

## CI

**Run 47004987653 on `4e2e3d82` (Gate 0): red.** The two causes are above.

**Run 47012499138 on `0bb1e0b6`: green, the done run.** 12m00s wall time. Receipt VALID: 10 pass, 0 fail, 0 not run, 5 not applicable (`evals-package-build` NEEDS_FULL_XCODE; the four `ci-native-*` NATIVE_UNCHANGED). `ci-model-integration` passed. Quick lane: 393 files, 393 passed, 0 failed, 13 deferred, lane time 440.6 s; the slowest file was `tests/recovery-review/owner-decision.tsx` at 97.9 s.

## Tests

New, in `tests/hub-execution/`: `v6885-gate-r-ci-words.ts` (7 proofs), `v6885-gate-r-repair-state.ts` (11), `v6885-gate-r-tools.ts` (2), `v6885-gate-r-old-job.ts` (7), with the fixture `fixtures/job_mx6nj1lw_072l.json`. The rehearsal case is in `v6885-gate-l-rehearsal.ts`. Rewritten under rule 19: `v6884-gate-c-hub.ts`, one assertion (the no-receipt log tail wording); none retired. See `docs/TEST_DISPOSITION.md`.

## Findings left open

- `recordCiRun` replaces the receipt that has the same gate id, so a repair's green run replaced the red receipt in `build.receipts` (the thread keeps the text). This predates Gate R. Carried.
- `diffByFile` splits on lines starting with `--- a/`, so a removed line reading `-- a/…` would split a hunk. Untested. Carried.
