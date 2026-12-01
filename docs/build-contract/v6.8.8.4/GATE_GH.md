# Gates G and H (sessions 4 and 5)

Built on Linux with tests. Not verified on Ty's Mac. Session 4 code: `25ac30d8`, `e9dfa20b`; tests: `ea5f739c`. Kickoffs: [SESSION_4](SESSION_4.md), [SESSION_5](SESSION_5.md).

## Gate G: G3, G4, G6 (session 4)

- **G3, no access is not "still waiting".** `ciReadFault` and `CI_READ_RETRIES` (3) in `hubCiLane.ts`.
  - Forbidden or private: shown at once, with the "Actions: Read-only" remedy.
  - Auth or not connected: "connect GitHub".
  - A reason from the publisher: named.
  - Offline or rate limit: retried, the last state kept, reported after 3 in a row.
- **G4, the checker against the writer that ran.**
  - `repositoryCrew` keeps a read-only seated reviewer and drops a retired local seat.
  - `writerThatRan` binds the check to the provider of `task.workerOverride`.
  - `independentChecks` and the crew line say, before any spend, whether an independent check is possible.
  - `diffReviewer` prefers a seated reviewer over a read-only Lead.
  - The review-batch binding in `hub.ts` is tested through `writerThatRan` and `diffReviewer`, not end to end.
- **G6, zero repairs means zero.** `hubRepairLimit.ts`: 0 means zero, unset means 2. The plan entry shows "Repair limit: ...". Five `|| 2` sites replaced.

## G2 (session 5): per-check results from the sandbox receipt

A green workflow is not enough. The Hub reads the receipt and says which checks passed, failed, did not run or were not applicable.

- **Which way the receipt is read: the job log, not the artifact.** The log GET is already on the publisher's allowed paths, is already used for a red run's tail (`service.jobLogTail`, with the redirect host check), and is plain text. The artifact needs a zip download and an unzip in the launcher, and two more allowed paths (list artifacts, download). Both need the same token permission (Actions: Read-only). GETs only.
- `service.mjs`: `readJobLog` (shared) and `sandboxReceiptText(jobId)`: the text between the whole-line markers (an echoed script line that quotes a marker does not count), at most 1 MB.
- `publisher.mjs` `ciRun` -> `sandboxEvidence`: the receipt is trusted only when `receiptShapeProblems` is empty, `payloadHash` matches, the commit is the candidate's sha, the stage is `sandbox-ci` and it is VALID. It returns evidence `receipt` with checks `[{id, result (passed, failed, not run, not applicable), code}]`, else evidence `missing` with a code: `NO_SANDBOX_JOB`, `NO_LOG_READER`, `LOG_NOT_READABLE`, `NOT_CONNECTED`, `LOG_NOT_READ`, `NO_RECEIPT_IN_LOG`, `RECEIPT_NOT_JSON`, `RECEIPT_MALFORMED`, `RECEIPT_HASH_MISMATCH`, `RECEIPT_OTHER_COMMIT`, `RECEIPT_OTHER_STAGE`, `RECEIPT_INVALID`, `RUN_CANCELLED`.
- The draft (`preview-pr` and `approve-pr`) is refused `CI_NOT_FOUND`, `CI_NOT_GREEN` or `CI_EVIDENCE_MISSING`. The PR body names the checks.
- `hubCiLane`: `ciVerdict` is green only on a trusted receipt with no failed check. A green workflow without one is `evidence-missing`: not green, not red. `ciCoverage`, `ciCoverageLine`, `ciRunLine`. `ciVerifyCodeChange` passes only on verdict green; missing evidence is inconclusive.
- `hub.ts` `recordCiRun` keeps evidence, evidence code and checks on the job's receipt. The checker's review content gets `ciOnTheCiMac` (verdict and per-check coverage). `hubBuildThread` `receiptPassed` and `receiptRan` follow the receipt verdict. `draftPrOffer` uses `ciVerdict`.
- **Tests:** `tests/work-queue/v6884-session5-g2.ts`, 7 proofs: run 46470632142's real shape (7 pass, 2 not run); a missing receipt; each trust rule; a failed check in a green workflow; the pure functions and `recordCiRun`. Helper `tests/support/sandboxCi.ts`. Rewritten under rule 19: `v6884-gate-c-publisher`, `v6884-gate-c-hub`, `v6884-gate-c-drive`, `v6884-gate-g-hub`, `v6884-gate-f-path` (the CI stand-in).

## G1 (session 5): reopening recovers the job

`hubBuild.ts`: `grantContract` (one place for the grant's contract), `grantTermsDiffer`, `publisherRecord` (the publisher's read-only `status`), `adoptGrant`, `recoverBuild`.

- When it runs: on reopening (HubThreadView, a repository job opened at job size), and after an uncertain reply to the grant (`grantFor`'s catch, when the publisher gave no refusal reason).
- It reads the publisher's status. A grant whose terms match the approved sheet (lane, base commit, paths, spend limit, dependency changes, ticket, the contract with the plan, not expired, not revoked) is restored on the job and nothing is asked again. Different terms: a problem note, consent cleared, "read the sheet again".
- The pushed head's CI run is read and recorded when finished. Then the next step is offered: **Continue from the push** (`hubCommands.continueBuild`: the task's checks run again on the saved change; the same gate returns the commit already pushed, so nothing is pushed again; then the checker; then `settleBuild` opens the draft), or the draft.
- **Proof (F1).**
  - (a) The reply after the grant dropped (503 offline after the publisher granted): Approve ok, the grant recorded with a `grant` event saying the reply was lost, one authorize, one dialog, one push, one writer turn, the draft opened.
  - (b) The page closed after the push, before the first CI result (the stored copy taken before the stop, `ownerStoppedAt` removed: a closed page never sets it). Recover: grant kept, pushed = the sha, CI green recorded, next recheck. `continueBuild` -> draft. Two dialogs, one authorize, one ref write, one writer turn, the checker ran, the draft's sha = the pushed sha.
  - The old "today's behaviour" reload case is retired (rule 19). A unit case covers `grantTermsDiffer`.
- **Known limit.** The reload is simulated with a JSON copy of the stored jobs. How the page's own load-time handling treats an in-flight task after a real close is not exercised here. Ty's typo job (close the page during the CI wait, reopen) checks it.

## G5 (session 5): one summary of the candidate

`src/utils/hubCandidate.ts`: `candidateSummary(job)` and `candidateSummaryText`.

- Headline: "Ready for your review: ..." only when CI is green on the receipt and every required reviewer line passed. Otherwise "Offered as a draft, not ready: ..." with the reasons.
- Then "Head <sha>.", the writer that ran (G4's record; a replaced writer is named and said), CI on the CI Mac with per-check coverage (G2), the checker's findings per required line, and the recorded spend with its basis (`jobSpendTruth`: provider actual, derived or partly unknown; the number of recorded calls).
- The summary is built once in `openDraftPr`. It is noted in the job's thread (a `review` event) and passed as `summary` to `preview-pr`. The publisher puts it in the PR body, so dialog 2's scope shows it. It refuses a summary that does not name the job branch's head (`SUMMARY_NOT_THIS_HEAD`) and bounds it (6,000 characters, no closing words).
- `draftPrOffer` returns the headline and a caveat when not ready. The draft is still offered for a blocking or missing review, said as such. The thread's draft offer shows the headline. The checkpoint commit text no longer says "Model/cost: Unknown".
- **Tests:** `tests/hub-execution/v6884-session5-g5.ts`: the same commit with a passing, a blocking and a missing review, through the real publisher.

## Gate H: built

- **H1.** Export defaults to JSON (`TaiTranscriptHistory`: menu order and the row's Export). `ExportButton` now keeps the caller's order; it ignored it before.
- **H2.** Base sentences no longer say "from the ticket". A disabled lane's reason starts with its name. "This job was not started from a ticket." is now "This is not a repository job (it has no repository copy or ticket)."
- **H3.** The sandbox stage stops after a failed typecheck (`stopsStageOnFail` on `ci-typecheck` in `probe-list.json`; later steps read not-run `STAGE_STOPPED`).
  - **The quick lane runs in parallel (session 5).** `scripts/quick-lane.mjs --jobs N` splits the computed list into N shards (slowest first to the least loaded, by `quick-lane-data.json` timings). One lane process per shard runs at once (`--run-files` child mode, its own TMPDIR each). Then the serial shard runs alone. Then each file that failed beside others reruns alone: a pass alone is FLAKY with `besideOthers` and prints "BESIDE OTHERS". The runner (`run-bundled-test.mjs`) is unchanged. `ci-quick-lane` picks jobs as 3/4 of the cores (1 to 8; `LOCAI_QUICK_JOBS` overrides) and records cores, jobs and `laneMs`.
  - **The serial shard** (`SERIAL_TESTS`): `v6821-contained-profile` ("stages and builds the whole source tree with a 3 GiB heap"), and every `REQUIRES_SWIFT` test ("builds Swift (swiftc uses every core)").
  - **VM:** macOS 27.2 (26B123), arm64, runner "locai-sandbox", 4 cores (`os.availableParallelism`), 8 GiB.
  - **Before:** quick lane 1,217 s one at a time (Ty's VM); run 46692628513 (156e3a4f): 1,354.67 s, 381 files, 379 passed, 1 failed, 1 flaky; whole run 27m26s. Run 46700969284 (8a6be67c): quick lane 2,566 s, run 48 min (red, F1).
  - **After:** run 46711050891 (a71ce919), green. The quick lane passed 382 of 382 in 481 s (`laneMs` 480,914) with 3 lane processes on the 4 cores. The shards ended at 307, 356 and 383 s; then 9 files ran alone for 98 s (Swift tests and `v6821-contained-profile`). No file failed beside others; 0 flaky. Whole run 13m24s (18:07:23 to 18:20:47), against 22m25s to 27m26s. The time box (full lane under 10 minutes) was met on the first push.
  - **Budget line**, on that run: "quick lane 481 s; slowest: tests/recovery-review/owner-decision.tsx 99 s, tests/surface-parity/gemini-surfaces-projects-ledger.tsx 83 s, tests/recovery-review/creative-closing-review.ts 50 s, scripts/probe/probe.test.mjs 36 s, tests/artifact-runtime/website-preview.tsx 33 s". It goes on the run's summary page (`GITHUB_STEP_SUMMARY`, where the receipt's comment also goes) and in the step log, with the TIMING, shard and BESIDE OTHERS lines. Why there: a passing receipt carries numbers only (house rule 1; `receipt.mjs` drops text on a pass), so the five slowest names cannot ride on the receipt. The receipt carries `laneMs` and `slow1Ms` to `slow20Ms`.
- **House rule 20 added:** `npx tsc -b` and the quick lane's own computed list before each push.

## CI

- Run 46711050891 on `a71ce919` (the CI-time push): green. Receipt 7 pass, 0 fail, 1 not applicable (`evals-package-build`, NEEDS_FULL_XCODE). Quick lane 382 of 382. Whole run 13m24s.
- The session's final tip: PENDING_RUN.
