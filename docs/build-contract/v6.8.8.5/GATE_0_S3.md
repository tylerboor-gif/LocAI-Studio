# Gate 0 (session 3): a job continues, keeps its lease in a hidden page, and says how to continue

Code push: commit 46997b6c, on `claude/trusting-bardeen-2ywdhk`. CI result: see the end of this file and [BUILD_STATE](../../../BUILD_STATE.md). Nothing here was tried on Ty's Mac. Kickoff: [SESSION_3](SESSION_3.md). Session 1's Gate 0 is [GATE_0](GATE_0.md).

## What each item changed, and why

**0.1 A report that says what is left is not done.** Before, a seat that obeyed the "2 calls left" warning stopped at 15 of 16 calls, the budget was not spent, and the turn was judged done before `REMAINING:` was read. Now a report with a `REMAINING:` line (also as `**REMAINING:**` or `- REMAINING:`) continues the task, up to Turns per task. No change is minted and nothing is pushed meanwhile. At the limit the job stops for Ty with the report and "Give it N more turns". A task the old engine closed with `REMAINING:` is reopened on load and held for Continue. The same holds for the checker's seat and for a repair.

**0.2 A job no longer dies when Ty walks away.** The cause is below. Four changes:
- A late renewal by the lease's own owner (same owner, same epoch, not stopped, not taken) is still the owner. It is not stale.
- A Web Lock per job keeps a second page out. A hidden page keeps its job; a closed or reloaded page gives it up at once.
- The lease heartbeat and the scheduler's waits run on a worker clock (`steadyTimer.ts`), which a hidden page does not slow.
- An abort says its own reason and holds the tasks paused-safely. "stopped by owner" is said only when the owner pressed Stop.

**0.3 A stopped job offers what continues it.** The stop says, in words, what Continue does. Continue releases every paused task, and the CI lane re-reads the run for the commit already pushed (at-tip checkpoint idempotency: the publisher returns the publication at the tip, no second push). An approved job never offers "Plan".

**0.4 Estimates read the cache, and the CI wait shows.** The estimate prices the re-sent prefix by each provider's cache rule (`cacheInputRates`). A tool task's output is no longer multiplied by the reasoning factor on top of figures measured with thinking. The header and the Crew tab say "Waiting on your CI Mac" with the run, instead of "Live · … 1 request" and "Nobody is mid-turn".

**0.5 A publishing grant can be renewed for the same job and branch.** Before, a new grant was refused while the job's branch existed (JOB_BRANCH_EXISTS), so a job still open at the end of its grant was dead with its money spent. Now the publisher has `renew`: it shows the macOS dialog, keeps every other term, and refuses a declined dialog, no `ownerApproved`, an end that is not later, past or over 24 h, a push pending, a moved branch, or no grant. A revoked grant is named GRANT_REVOKED. The job header offers "Renew the publishing grant", and a renewed job continues by itself.

## 0.2: the cause, confirmed by elimination from the export

Export of job_mx7mlc44_6mv6, 14:31:23 on 12-03:

- `artifact.checking` began at 14:20:00. At 14:28:53, nine minutes later, `scheduler.stopped` said "stopped by owner".
- There is no `job.stopped` event and no `scheduler.paused` event.
- The task stayed `doing`. `stopJobByOwner` would have put it back to `todo`, so it did not run.
- The only other path that aborts the run is the heartbeat's "Stale execution owner", after a renewal that arrived late in a hidden page (a lease lives 30 s; a hidden page runs a timer about once a minute after five minutes).

So the cause is the late renewal, and the old abort wrote the wrong reason. This was read from the export by elimination. It was not measured on a Mac.

## Every timer on a job's path

What a timer that fires only once a minute does to each.

| Class | Timer | Once a minute does |
|---|---|---|
| C, lease-critical | Lease heartbeat: 8 s against a 30 s lease. Now on the worker clock (`steadyTimer.ts`). | Renewal lands after the lease ends. Fatal before; now the owner's late renewal counts and the clock is steady. |
| C, lease-critical | `assertJobLease` after `waitRecoveryBackoff` (`hub.ts` about line 4500). | Checks the lease after a wait. A lease lost while hidden would end the run. Now covered by the late-renewal rule. |
| B, slow if throttled, not fatal | The scheduler's 400 ms waits (now `steadyWait`). | Each step could take a minute. Now steady. |
| B | The CI poll, 30 s (now `steadyWait`). | The CI wait reads the run once a minute at worst. Slower, not wrong. Now steady. |
| B | Provider poll and retry waits: `providerExecution.ts:79-90`, `gemini.ts:583/614/980`, `geminiInteractionsEngine.ts:701/722`, `geminiFiles.ts:93`, `geminiInteractions.ts:9`, `api.ts:741`. | A poll or a retry waits up to a minute. Slower, not fatal. Left as they are. |
| A, harmless | `streamWatchdog` (cleared on each chunk). | Cleared before it matters. |
| A | `withDeadline`, 180 s. | A late fire only ends a stuck call later. |
| A | The `ask_owner` wait. | Waits for a person. |
| A | The persist debounce, 250 ms. | A save lands later. |
| Not throttled | The Node publisher's timers: `READ_WAIT_MS` 120 s, fetch 10 s and 30 s. | They run in Node, not in the page. |

## 0.5 findings: the several-model job

Read by a Sonnet agent on 12-03. Money figures are estimates from real per-turn costs.

**Turns and wallets.** Defaults: 16 calls per turn, 4 turns per task, 2 repairs, CI wait 40 min, spend limit $5. Each seat's wallet follows the spend limit ($5 each). A seat that stops at 14 or 15 calls with REMAINING uses about 56 to 60 of the 64 calls a task allows, so 2 to 4 turns fit. The Lead plans one writing task per model, with max(3, floor(12/N)) acceptance lines each. At about $0.48 per writer turn:
- Two models: 4 to 8 writer turns, $1.9 to $3.9 before repairs. Two repairs of 2 to 4 turns add $1.9 to $3.8.
- Four models: 8 to 16 writer turns, $3.8 to $7.7 in the first pass.

**What stops first.** (1) The job's spend limit: with four models in the first pass, with two around repair 1 or 2. (2) The repair limit, 2 per lineage (`hubRepair.ts:67`). (3) Turns per task, only if a fifth turn is needed. (4) Grant hours, last. REMAINING continuation raises spend, so $5 is reached sooner.

**Does a repair get CI's words for each model.** Yes. `hubRepair.ts:96` calls `ciRepairEvidence` (`hubCodeJob.ts:237-258`), which includes the whole CI failure text. Each model's line comes first (`hubCiLane.ts:195-197`), so it survives the 40-line cap. Two limits: shared typecheck errors from several models share the 40 lines; and the 30,000-character diff cap is shared across files in order, so a later model's diff can be cut ("read the rest with workspace_read"). The failure lines are not filtered by open model: a done model's failing file still reaches the repair prompt, which then says not to touch done models' files. Left for session 4 (question b).

**A model whose request-shape test is named but not written** (this job's exact state). `ci-model-integration.mjs` returns fail with INTEGRATION_TEST_MISSING, model result 'missing' and "the file does not exist". The page's CI verdict is red. The repair prompt names "<model>: its request-shape test file does not exist" and the path. NO_REQUEST_SHAPE_TEST is the other case: no REQUEST_SHAPE_TESTS entry, verdict incomplete. Before CI, only the REMAINING rule stops an unfinished writer from pushing; its pattern used to miss `**REMAINING:**` and `- REMAINING:` and was widened in this gate.

**Grant hours.** GRANT_HOURS is 8 (`hubBuild.ts:89`), set at approval. One CI run takes about 12.6 min. Two models: about 45 to 60 min for the first pass and 25 to 30 min per repair, about 2 h with two repairs. Four models: about 1.2 h first pass, about 2.2 h with two repairs of one lineage; worst case, each lineage repairs separately twice, about 5 h. At 5 repairs per lineage it is about 9 h, over 8. So 8 hours fit at the default repairs and do not fit at 5 repairs per lineage. `publishingEnded` fires only after a push. With 0.5's renewal, a job still open when the grant ends can be renewed instead of dying.

**The two-model rehearsal with seats built from the real export** (from the tests): seats stop one call early with REMAINING, take two turns a task. No limit stops it. Turns: shared 2, 1; per model 2, 2, 2. Spend: shared $0.93, neon $0.76, xenon $0.80 (including a $0.028 repair); total $2.52 over 134 requests.

## 0.4: the estimate

Job job_mx7mlc44_6mv6 (checker, then a writer for each of two tasks):

| | Total | Checker | Writer 1 | Writer 2 |
|---|---|---|---|---|
| Exported estimate | $8.92 | $0.173 | $3.944 | $4.793 |
| Gate 0's rule | $1.92 | $0.055 | $0.858 | $0.994 |
| Actual | $1.07 | $0.107 | $0.470 | $0.489 |

Cause of the overshoot. Every re-sent round was priced as fresh input. A tool task's output was multiplied by the reasoning factor on top of figures measured with thinking included. Real per-request output in that export: tool rounds 60 to 530 tokens, reports 1,534 to 4,016.

The rehearsal's main case is now within x2 per task (x0.74 to x1.83).

A number to watch, not a claim: in the two-model rehearsal case, the per-task estimates (about $0.28 to $0.30) sit well under the scripted spend ($1.0 to $1.9). That case's scripted usage reports no cached input, so the script spends as if nothing were cached. Whether real two-model jobs land near the estimate is not known until one runs.

## Tests added, and each fails on f9e61e91

From `docs/TEST_DISPOSITION.md`, session 3 sections.

| Test | What it proves |
|---|---|
| `tests/hub-execution/v6885-s3-gate0-turns.ts` | A turn at 15 of 16 calls with the two real reports is not done. REMAINING in markdown forms counts, a phrase does not. The turns stop says "Give it N more turns". Continue releases every paused task, and nothing is pushed twice. `reopenReportedRemaining` also on load. An approved job never offers Plan. A grant that ended offers renew. |
| `tests/hub-execution/v6885-s3-gate0-hidden.ts` | On a clock that fires every timer once a virtual minute, a job runs a model turn, a CI wait and the draft with no `scheduler.stopped`. The header says "Waiting on your CI Mac". A second page cannot take a live job; the owner's late renewal succeeds; a released lease is taken. A lease-loss abort is not "stopped by owner"; Stop's is. |
| `tests/hub-execution/v6885-s3-gate0-estimate.ts` | A tool-reading task is estimated at under half the no-cache figure, within 3% of Anthropic's cache rule. A model with no published cached rate, and a task that re-sends nothing, get no discount. |
| `tests/work-queue/v6885-s3-gate0-publisher.ts` | A new gate at the branch tip returns the publication already there (no second push). `renew` works after the dialog and refuses every case listed under 0.5. Its GRANT_REVOKED proof needed the name added to the launcher's list of reasons (`scripts/github/service.mjs`), which the push did. |
| `tests/hub-execution/v6885-gate-l-rehearsal.ts` (cases added) | Two real writer tasks with REMAINING, and the turns-limit stop. The two-model case with real-export seats. The main case with cached usage measured from the export. |

Rewritten under rule 19: `durable-ownership.ts` (epoch-fencing words; new proof that a late renewal by the owner is not stale), `interrupted-hub-economics.ts` (the fenced dispatch's full sentence), `v6885-gate-r-old-job.ts` (a grant that ended can be renewed). Fixture: `tests/hub-execution/fixtures/v6885-s3-neon-export-shape.json`.

## Questions for Ty

- (a) TIA speaks up about a new model under "Important". Default: yes, once per model.
- (b) The repair prompt does not filter a done model's failure lines. Default: leave it for session 4.

## CI result and the Web Lock on Node 24

- Run 47148307421 on 46997b6c (Gate 0 code) failed only because the CI Mac's disk was full (ENOSPC; 253 of 363 quick-lane files could not be built). No assertion of Gate 0 code failed.
- Fix e3260b4b: the sandbox-ci.yml step "Runner disk (LocAI's leftovers from cut-off runs)" removes LocAI's own temp folders older than an hour (left by runs cut off by cancel-in-progress or the time limit, which never reach their cleanup) and prints the disk. Run 47150934677 on e3260b4b showed it: 1,977 leftover folders, 2.0 GiB removed; free space 998 MiB to 2.9 GiB (41 GiB disk). The runner is still tight on space; a ::warning:: prints under 8 GiB.
- Run 47150934677 then failed 10 files for a real Gate 0 bug. The CI Mac runs Node 24, which has Web Locks (navigator.locks); this Linux container runs Node 22, which has none, so the container never exercised the lock. Gate 0.2's Web Lock was taken per LEASE, so a page refused itself: its own next scheduler, or the owner's decision (finalization lease) taken while a finished run's release was still settling, asked for a lock the same page held and got nothing ("timed out waiting for review settles"). The 10: tests/recovery-review/owner-decision.tsx, tests/artifact-contracts/repair-bookkeeping.ts, tests/recovery-review/closing-review.ts, tests/artifact-runtime/runtime-ii-reissue.ts, tests/hub-execution/job-level-live.tsx, tests/hub-execution/v6885-s3-gate0-hidden.ts, tests/hub-execution/owner-revision-reconciliation.tsx, tests/hub-execution/durable-ownership.ts, tests/recovery-review/creative-closing-review.ts, tests/provider-wire/hub-spend-authority.tsx.
- Fix ce79d42a + 98e93559 (src/utils/hubOwnership.ts): the lock keeps OTHER pages out and belongs to the page per job (pageHolds). It is asked for once; a new lease of the page supersedes its earlier ones; within one page the lease decides as before (time); it is let go only when the page has neither leases of the job nor acquires in flight (98e93559 closed a race a test found: a run's release settling during the owner's finalization acquire could let go of the lock under the new lease).
- Proof on the CI Mac (Node 24, real navigator.locks) by focus runs (sandbox-ci dispatched with `focus`; a focus run is never a gate's green): run 47158183143 on ce79d42a, 9 of the 10 files (all but the hidden test, then being rewritten): 9/9 pass, typecheck clean. Run 47161713196 on 98e93559: all 10 plus tests/hub-execution/v6885-s3-gate0-turns.ts and tests/hub-execution/v6885-gate-l-rehearsal.ts: 12/12 pass, typecheck clean.
- Full push run 47163028692 on b3aec46b: green. sandbox-ci VALID, 10 probes pass, quick lane 364 of 364 files, no flaky, no known failures; the disk step left 2.9 GiB free.
- Which runtime Ty's Hub uses: Ty confirmed (12-03) he runs LocAI's Hub in Chrome, so the lock in real use is Chrome's navigator.locks with Chrome's IndexedDB, per browser tab/page.
- What covers it: scripts/hub-ownership-browser.test.mjs bundles hubOwnership.ts with esbuild and runs it in two pages of one Chromium context with real Web Locks and IndexedDB (page B is refused even an hour later; page A retakes its own expired lease and its finalization lease is granted; once A closes, B takes the job at the next epoch). It passes in this Linux container's Chromium and fails on 46997b6c's lock. It does NOT run on the CI Mac: Playwright is not installed there, and the test reports SKIPPED/NOT RUN ("not a pass"). So on the CI Mac only Node 24's navigator.locks is exercised, which is not Chrome's. The Node tests (tests/hub-execution/v6885-s3-gate0-hidden.ts) cover the logic with an in-memory lock fake and run both without Web Locks (Node 22) and with them (Node 24 on the CI Mac).
- Said plainly: Chrome's own lock is proven only here in Chromium, not on Ty's Mac and not on the CI Mac. Ty's retest is the first time it runs in his Chrome.

## After Ty's retest (12-03): Continue refused for a missing fingerprint

What Ty saw. On `job_mx7mlc44_6mv6` Continue was refused twice, once per writer: "The contained workspace changed but no durable checkpoint fingerprint was stored. Resume is blocked until the workspace is reconciled." Each writer had logged `task.output-checkpoint` "0 file(s) · durable". That line counts job files, which a contained-copy job does not use, so 0 is expected there and says nothing about the copy.

Cause (commit `ea7f582a`). Every write stores the contained copy's fingerprint on the task and on the job ledger. A worker's end-of-turn checkpoint then took the fingerprint from the code-change record and wrote it over the task's. That record is created only after the designated producer's own checkpoint (writer 2 in Ty's job, minted after its reply), so at both writers' checkpoints it held nothing and both fingerprints were erased.

What changed:
- The end-of-turn and check checkpoints take the fingerprint from the change record, else from the job ledger, and leave a stored one alone when there is neither (`copyFingerprint` in `hub.ts`).
- The continuity check (`resumeContinuityReason`) accepts a task with changed files and no fingerprint of its own when the live copy matches the job ledger's durable fingerprint, so a job saved before this fix continues. A copy that changed after is still refused.
- `tryAutoFailover` (run when the Crew tab opens) asked the check without the job's file authority. The authority is now a required argument.
- The diagnostics export called this contained job "standalone-job-files" (hard-coded). It now says "contained-workspace" and carries a `continuity` block: each task's changed files and fingerprint, the job ledger's, the change record's.

Ty's two questions:
1. Did a job started on `46997b6c` to `b062d48a` keep the fingerprint after a writer turn? No. And no test proved that a paused-then-continued job got past the check, so Gate 0.3's claim was untested on this path. `tests/hub-execution/v6885-s3-resume-fingerprint.ts` now proves it through the real engine. Four proofs: a writer that edited files keeps its fingerprint across close and reload, and Continue runs its next turn; Ty's saved state continues; a changed copy is refused (the control); two sequential writers both keep theirs. Three fail on `b062d48a`; the changed-copy refusal is the control and passes on both.
2. Was the moved branch tip a cause? No. The fingerprint was erased at the writer's end-of-turn checkpoint, before the push, and the CI lane never touches it.

CI result: run 47184671511 on `ea7f582a` is green (sandbox-ci VALID, 10 probes pass, quick lane 355 of 355). Nothing is verified on Ty's Mac.
